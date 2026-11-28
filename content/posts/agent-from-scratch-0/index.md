---
title: "从零构建Agent-#0 框架"
date: 2026-07-01T19:40:09+08:00
tags: ["Agent", "Cpp", "Software", "Tool"]
summary: "从零构建一个属于自己的 Agent 是一个非常简单且有用的事情，它可以帮助你完成很多现有 Agent 无法做到的事情，例如同时执行 Agent 提示词和执行 shell 指令。"
draft: false
katex: false
toc: false
---

从零构建一个属于自己的 `Agent` 是一个非常简单且有用的事情，它可以帮助你完成很多现有 Agent 无法做到的事情，例如同时执行 Agent 提示词和执行 shell 指令。

相较于大语言模型（LLM），Agent可以执行工具，进行自主决策，拥有了更高的LLM交互效率以及本地工作完成能力。然而随着Agent软件的发展以及用户日益增长的需求，现代Agent软件需要拥有更多功能：任务规划、长期记忆、权限控制、会话管理、多Agent协作等，这让Agent不仅仅是一个能够工具调用的LLM交互循环那么简单。

本系列文章将会使用 `C++` 实现一个支持插件机制的 Agent ，并逐步完成上述的几个功能。对应的代码将会开源到 [Github](https://github.com/gresces/AgentFromScratch)。

根据当前项目文档，这个系列的第一阶段目标更明确：先完成一个能在终端独立运行的 Agent 核，再在核心稳定后扩展展示层和更多插件。项目使用 `C++23` 和 `Xmake v3`，核心产物输出到 `bin/afs`，默认配置读取 `${XDG_CONFIG_HOME:-~/.config}/afs/config.json`。

```sh
cd core
xmake
./bin/afs                              # TUI 模式
./bin/afs config.json "What is 2+2?"   # 控制台模式，单次问答
```

当前最小闭环已经不只是“LLM + 工具调用”这一条路径，而是包含配置加载、模型抽象、运行时插件、Agent 树、上下文管理、状态机 Loop、工具注册和 TUI 交互的一整套骨架。

### 架构设计

本Agent使用三层设计框架：用于配置读写、网络请求、日志保存的基础层，用于 Agent Loop 的核心层，以及用于交互的TUI层。

#### 基础层设计

基础层拥有如下几个模块：

- log
- config
- models

三个层的用途从名字上一目了然。程序启动后，首先启动 log 模块，之后启动 config 模块，models 模块在主Agent 启动时构造。

```cpp
// main.cc runConsole()
AFS_Logger::init();

auto& config_manager = AFS_ConfigManager::instance();
// ...
auto models = AFS_LoadModelsConfig(config_manager);
// ...
auto agent = AFS_Agent::createMain();
```

从当前实现看，启动路径还会多做一步：通过 `AFS_PluginManager` 从默认插件目录加载运行时插件和工具插件，再创建主 Agent 并注册工具。插件默认安装在 `${XDG_CONFIG_HOME:-~/.config}/afs/plugins/<type>/`，按 `context`、`loop`、`tool` 等类型分目录管理。

#### 核心层设计

核心层拥有如下模块：

- loop
- tool
- context
- …

前三个模块可以说是一个Agent程序的必备要素：Agent循环、工具调用、上下文管理。循环提供了自动化功能，工具调用让Agent脱离了LLM，上下文管理为LLM提供了任务执行的完整过程。

通常而言，启动一个Agent Loop时，首先需要：初始化上下文管理器、注册工具列表。

```cpp
// loop.cc
std::string AFS_Loop::run(
    AFS_Context& context,
    AFS_ToolRegistry& tools,
    const AFS_Model& model,
    const std::string& agent_uuid
)
```

当前版本里，`context` 和 `loop` 已经从固定实现抽成运行时插件：`ContextPluginSimple` 负责消息历史和 token 计数，`LoopPluginSimple` 负责 LLM / tool execution loop。工具也走同一套插件体系，已有 `compute`、`bash`、`file`、`mcp` 几个工具插件。这样主程序只需要依赖 `core/include/afs.hh` 暴露出来的公共 API，而不需要知道每个插件的内部实现。

Agent 自身采用树状结构：程序只有一个主 Agent，子 Agent 由父节点独占持有，并继承父 Agent 已注册的工具。这里还有一个很重要的生命周期约束：工具注册表里的 `std::function` 必须先释放，再卸载插件动态库，否则函数对象可能在析构时访问已经 `dlclose` 的代码段。

#### 交互层

这一层主要是两方面的功能：向下进行交流，向上提供交互

- agent, message
- layout, keymap, input

我在这里将tui设计为一个程序入口，通过bridge与Agent核心层进行交互，向上通过布局、键盘映射、输入等在终端中提供界面

### 小结

这是当前的 Agent 的骨架结构，之后将会在这个架构上填充内容。
