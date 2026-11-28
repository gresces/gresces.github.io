---
title: "用 C ABI 编写可动态加载的 C++ 插件"
date: 2026-06-13T22:33:03+08:00
tags: ["Cpp", "Plugin", "Software"]
summary: "C++ 插件系统最容易踩坑的地方不在 dlopen 或 LoadLibrary 本身，而在动态库边界上：C++ 名字改编、编译器 ABI、对象析构位置、动态库卸载顺序都会影响稳定性。一个实用的做法是把动态库边界压缩成一小组 C ABI 函数，业务接口仍然留在 C++ 里。"
draft: false
katex: false
toc: false
---

C++ 插件系统最容易踩坑的地方不在 `dlopen` 或 `LoadLibrary` 本身，而在动态库边界上：C++ 名字改编、编译器 ABI、对象析构位置、动态库卸载顺序都会影响稳定性。一个实用的做法是把动态库边界压缩成一小组 C ABI 函数，业务接口仍然留在 C++ 里。

### 基本思路

宿主程序和插件之间只约定两层接口：

1.  **C++ 抽象接口**：宿主拿到插件对象后，通过虚函数调用插件能力。
2.  **C ABI 导出函数**：宿主只通过固定符号创建、销毁对象，并读取必要元信息。

不要直接从宿主里调用插件的 C++ 构造函数，也不要要求宿主 `delete` 插件对象。对象应当在哪里创建，就在哪里销毁。

### 定义插件接口

先把宿主需要调用的能力写成一个稳定的 C++ 抽象基类：

```cpp
#pragma once

#include <cstdint>

inline constexpr std::uint32_t PluginAbiVersion = 1;

class Plugin {
  public:
    virtual ~Plugin() = default;

    virtual const char* name() const = 0;
    virtual void start() = 0;
    virtual void stop() = 0;
};
```

这份头文件需要同时给宿主和插件使用。只要这个接口发生 ABI 不兼容变化，例如增加纯虚函数、修改参数类型、改变对象所有权规则，就应当提升 `PluginAbiVersion`。

### 固定导出的 C ABI

动态库只导出一组简单函数：

```cpp
extern "C" std::uint32_t pluginAbiVersion();
extern "C" Plugin* createPlugin();
extern "C" void destroyPlugin(Plugin* plugin);
```

为了兼容 Windows 和 POSIX，可以定义一个导出宏：

```cpp
#if defined(_WIN32)
#define PLUGIN_EXPORT extern "C" __declspec(dllexport)
#else
#define PLUGIN_EXPORT extern "C" __attribute__((visibility("default")))
#endif
```

`extern "C"` 的作用是禁止 C++ name mangling。这样宿主可以稳定地用 `"createPlugin"` 这样的字符串查找符号，而不是依赖编译器生成的 C++ 符号名。

### 编写插件动态库

插件内部可以正常写 C++ 类：

```cpp
#include "plugin_api.hpp"
#include "plugin_export.hpp"

#include <iostream>

class HelloPlugin final : public Plugin {
  public:
    const char* name() const override {
        return "hello";
    }

    void start() override {
        std::cout << "hello plugin started\n";
    }

    void stop() override {
        std::cout << "hello plugin stopped\n";
    }
};

PLUGIN_EXPORT std::uint32_t pluginAbiVersion() {
    return PluginAbiVersion;
}

PLUGIN_EXPORT Plugin* createPlugin() {
    return new HelloPlugin();
}

PLUGIN_EXPORT void destroyPlugin(Plugin* plugin) {
    delete plugin;
}
```

这里最重要的是 `createPlugin` 和 `destroyPlugin` 成对出现。宿主不直接 `delete`，而是调用插件动态库导出的 `destroyPlugin`。这样可以避免跨模块分配器、析构函数代码位置和卸载顺序造成的问题。

### 宿主侧加载动态库

POSIX 平台可以用 `dlopen` / `dlsym` / `dlclose`：

```cpp
#include "plugin_api.hpp"

#include <dlfcn.h>

#include <cstdint>
#include <stdexcept>
#include <string>

using AbiVersionFn = std::uint32_t (*)();
using CreatePluginFn = Plugin* (*)();
using DestroyPluginFn = void (*)(Plugin*);

template <typename Fn>
Fn loadSymbol(void* library, const char* name) {
    dlerror();
    void* symbol = dlsym(library, name);
    const char* error = dlerror();
    if (error != nullptr) {
        throw std::runtime_error(std::string("missing symbol: ") + name);
    }
    return reinterpret_cast<Fn>(symbol);
}

void* library = dlopen("./libhello_plugin.so", RTLD_NOW);
if (library == nullptr) {
    throw std::runtime_error(dlerror());
}

auto pluginAbiVersion = loadSymbol<AbiVersionFn>(library, "pluginAbiVersion");
auto createPlugin = loadSymbol<CreatePluginFn>(library, "createPlugin");
auto destroyPlugin = loadSymbol<DestroyPluginFn>(library, "destroyPlugin");

if (pluginAbiVersion() != PluginAbiVersion) {
    dlclose(library);
    throw std::runtime_error("plugin ABI version mismatch");
}

Plugin* plugin = createPlugin();
if (plugin == nullptr) {
    dlclose(library);
    throw std::runtime_error("createPlugin returned nullptr");
}
```

Windows 上对应的是 `LoadLibraryA`、`GetProcAddress` 和 `FreeLibrary`。符号查找的思路相同，只是系统 API 不一样。

### 用 RAII 管住生命周期

实际项目里不要让裸的动态库句柄和插件指针散落在代码里。可以把它们放进一个只可移动的 RAII 类型：

```cpp
class LoadedPlugin {
  public:
    LoadedPlugin(void* library, Plugin* plugin, DestroyPluginFn destroy)
        : library_(library), plugin_(plugin), destroy_(destroy) {}

    ~LoadedPlugin() {
        reset();
    }

    LoadedPlugin(const LoadedPlugin&) = delete;
    LoadedPlugin& operator=(const LoadedPlugin&) = delete;

    LoadedPlugin(LoadedPlugin&& other) noexcept
        : library_(other.library_),
          plugin_(other.plugin_),
          destroy_(other.destroy_) {
        other.library_ = nullptr;
        other.plugin_ = nullptr;
        other.destroy_ = nullptr;
    }

    LoadedPlugin& operator=(LoadedPlugin&& other) noexcept {
        if (this != &other) {
            reset();
            library_ = other.library_;
            plugin_ = other.plugin_;
            destroy_ = other.destroy_;
            other.library_ = nullptr;
            other.plugin_ = nullptr;
            other.destroy_ = nullptr;
        }
        return *this;
    }

    Plugin& get() const {
        return *plugin_;
    }

  private:
    void reset() {
        if (plugin_ != nullptr && destroy_ != nullptr) {
            destroy_(plugin_);
            plugin_ = nullptr;
        }
        if (library_ != nullptr) {
            dlclose(library_);
            library_ = nullptr;
        }
    }

    void* library_ = nullptr;
    Plugin* plugin_ = nullptr;
    DestroyPluginFn destroy_ = nullptr;
};
```

析构顺序必须是先销毁插件对象，再关闭动态库。插件对象的虚表、析构函数和成员函数实现都在动态库里；如果先 `dlclose`，再析构对象，就可能跳到已经卸载的代码。

### 完整加载函数

把加载、符号解析、ABI 校验和对象创建收束到一个函数里：

```cpp
LoadedPlugin loadPlugin(const std::string& path) {
    void* library = dlopen(path.c_str(), RTLD_NOW);
    if (library == nullptr) {
        throw std::runtime_error(dlerror());
    }

    try {
        auto pluginAbiVersion = loadSymbol<AbiVersionFn>(library, "pluginAbiVersion");
        auto createPlugin = loadSymbol<CreatePluginFn>(library, "createPlugin");
        auto destroyPlugin = loadSymbol<DestroyPluginFn>(library, "destroyPlugin");

        if (pluginAbiVersion() != PluginAbiVersion) {
            throw std::runtime_error("plugin ABI version mismatch");
        }

        Plugin* plugin = createPlugin();
        if (plugin == nullptr) {
            throw std::runtime_error("createPlugin returned nullptr");
        }

        return LoadedPlugin(library, plugin, destroyPlugin);
    } catch (...) {
        dlclose(library);
        throw;
    }
}
```

调用侧只需要处理 `LoadedPlugin`：

```cpp
LoadedPlugin plugin = loadPlugin("./libhello_plugin.so");

plugin.get().start();
plugin.get().stop();
```

### 编译示例

Linux 下可以这样编译插件：

```sh
c++ -std=c++20 -fPIC -shared hello_plugin.cpp -o libhello_plugin.so
```

宿主程序需要链接动态加载库：

```sh
c++ -std=c++20 main.cpp -ldl -o host
```

如果希望默认隐藏其它 C++ 符号，只暴露 `PLUGIN_EXPORT` 标记的入口，可以给插件加上：

```sh
-fvisibility=hidden
```

这能减少无意导出的符号，也能让 ABI 边界更清楚。

### 需要注意的边界

#### ABI 版本只挡住显式不兼容

整数版本号很简单，但也很粗。只要 `Plugin` 的虚函数布局、参数类型、异常边界或对象所有权规则变了，就需要提升版本。否则宿主可能成功加载插件，但后续调用已经不是同一份 ABI 约定。

#### 不要跨边界传递复杂所有权

尽量避免让宿主和插件互相释放对方分配的对象。简单指针可以传，但所有权要明确。字符串可以优先用 `const char*` 指向插件内部稳定存储，或者提供成对的创建/释放函数。

#### 不要让异常跨动态库边界传播

如果宿主和插件不是同一编译器、同一标准库、同一编译选项构建，跨边界传播 C++ 异常风险很高。更稳妥的做法是在 C ABI 函数内部捕获异常，返回空指针、错误码，或提供 `lastError()` 之类的错误查询接口。

#### 卸载前停止插件

如果插件启动了线程、注册了回调、打开了文件或持有外部资源，宿主应当先调用插件的 `stop()`，确认这些活动都结束，再销毁对象和卸载动态库。否则后台线程可能继续执行已经卸载的代码。

### 小结

这种插件写法的核心是：

> 用 C ABI 建立最小、稳定、可查找的动态库入口；用 C++ 虚函数表达插件能力；用插件自己的销毁函数释放插件对象；用 RAII 保证对象先销毁、动态库后卸载。

它不依赖特定业务项目，也不要求把整个插件接口都改成 C。对单进程、同语言、需要动态扩展能力的 C++ 程序来说，这通常是复杂度和安全性之间比较平衡的一种方案。
