---
title: "使用ssh连接toolbox"
date: 2025-06-16T18:41:43+08:00
tags: ["Tool", "Container"]
summary: "使用vscode连接toolbox容器比较困难，使用ssh是其中一条比较简单的途径。"
draft: false
katex: false
toc: false
---

使用vscode连接toolbox容器比较困难，使用ssh是其中一条比较简单的途径。

本文是[Integrating Fedora Toolbox into VS Code (with the help of SSH)](https://jurf.github.io/2020/03/24/vscode-toolbox/)的译介，原作者Juraj Fiala。

## 创建一个toolbox容器

```shell
toolbox create test
toolbox enter test
```

## 在容器中使用运行sshd

在toolbox几乎不能在root环境下使用systemd,因此无法通过常规的sshd service的方式使用它。因此需要手动执行sshd运行openssh守护程序。

### 安装openssh-server

```shell
dnf install openssh-server
```

### 手动运行openssh守护程序

由于不能通过systemd运行sshd，因此不能触发`sshd-keygen.target`来生成密钥，需要手动进行这一步骤。运行下面其中一条指令即可。

```shell
/usr/libexec/openssh/sshd-keygen rsa
/usr/libexec/openssh/sshd-keygen ecdsa
/usr/libexec/openssh/sshd-keygen ed25519
```

修改容器中的`/etc/ssh/sshd_config`，添加下面的设置

```shell
# For VS Code
Port 2234                 # Prevent conflicts with other SSH servers
ListenAddress localhost   # Don’t allow remote connections
PermitEmptyPasswords yes  # Containers lack passwords by default
PermitUserEnvironment yes # Allow setting DISPLAY for remote connections
```

之后运行指令启动sshd

```shell
/usr/sbin/sshd
```

## 连接

在宿主机的配置文件`~/.ssh/config`中添加如下行：

```shell
Host toolbox-test
    HostName localhost
    Port 2234
```

之后就可以使用`ssh toolbox-test`连接toolbox开发容器了。

## 注意

原作者提示：

> Bonus tip: Open your projects via /var/home/… instead of /home/… to avoid symlink bugs.

我在使用中没有遇到这类bug。

------------------------------------------------------------------------

1.  [Integrating Fedora Toolbox into VS Code (with the help of SSH)](https://jurf.github.io/2020/03/24/vscode-toolbox/)
