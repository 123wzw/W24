# Needleman-Wunsch 全局序列比对 - WebAssembly 版本

这是一个基于 WebAssembly 的高性能基因序列比对工具，使用 Rust 实现 Needleman-Wunsch 算法，并在浏览器中运行。

## 功能特性

- 🧬 **Needleman-Wunsch 全局序列比对算法**
- 📁 **FASTA 文件上传支持** - 支持 .fasta, .fa, .fna, .txt 格式
- ⚙️ **可配置参数** - 匹配得分、错配罚分、空位罚分
- 📊 **比对结果可视化** - 得分统计、序列一致性、匹配/错配/空位数量
- 📈 **得分矩阵展示** - 完整的动态规划矩阵和回溯路径可视化
- 🚀 **WebAssembly 加速** - Rust 编译为 Wasm 提供高性能计算
- 🔄 **JavaScript 回退** - 无 Wasm 时自动使用 JS 实现
- ⚡ **Web Worker 异步计算** - 长序列计算不阻塞 UI 线程
- 📊 **实时进度显示** - 计算进度条和百分比
- ❌ **可取消计算** - 随时中断长时间运行的计算任务

## 项目结构

```
W24/
├── index.html                  # 主页面
├── style.css                   # 样式文件
├── app.js                      # 前端应用逻辑（包含 JS 回退实现）
├── examples/                   # 示例 FASTA 文件
│   ├── seq1.fasta
│   ├── seq2.fasta
│   ├── hemoglobin_alpha.fasta
│   └── hemoglobin_beta.fasta
├── needleman_wunsch_wasm/      # Rust Wasm 项目
│   ├── Cargo.toml
│   └── src/
│       └── lib.rs              # Needleman-Wunsch Rust 实现
├── pkg/                        # 编译后的 Wasm 模块（构建后生成）
└── README.md
```

## 快速开始（无需构建 Wasm）

由于项目包含完整的 JavaScript 回退实现，您可以直接运行：

### 方法 1：使用 Python 启动 HTTP 服务器

```bash
# Python 3
python -m http.server 8080

# Python 2
python -m SimpleHTTPServer 8080
```

### 方法 2：使用 Node.js

```bash
npx http-server . -p 8080
```

### 方法 3：使用 VS Code Live Server 扩展

安装 Live Server 扩展后，右键点击 `index.html` 选择 "Open with Live Server"。

然后在浏览器中访问 `http://localhost:8080`

## 使用方法

1. 上传两个 FASTA 格式的序列文件，或直接在文本框中输入序列
2. 调整比对参数（可选）：
   - 匹配得分：默认 2
   - 错配罚分：默认 -1
   - 空位罚分：默认 -2
3. 点击"开始比对"按钮
4. 查看比对结果和得分矩阵

## 构建 WebAssembly 模块（可选）

### 前置要求

1. 安装 Rust：https://www.rust-lang.org/tools/install
2. 安装 wasm-pack：

```bash
cargo install wasm-pack
```

### 构建步骤

```bash
cd needleman_wunsch_wasm
wasm-pack build --target web --out-dir ../pkg
```

构建完成后，`pkg` 目录将包含：
- `needleman_wunsch_wasm.js` - JavaScript 绑定
- `needleman_wunsch_wasm_bg.wasm` - WebAssembly 模块
- 其他类型定义文件

### 验证 Wasm 加载

打开浏览器开发者工具（F12），在控制台中看到 "Wasm 模块加载成功" 即表示 Wasm 已成功加载并使用。

## Needleman-Wunsch 算法说明

Needleman-Wunsch 算法是一种全局序列比对算法，用于比较两个序列的相似性。

### 算法步骤

1. **初始化矩阵**：创建 (m+1) × (n+1) 的得分矩阵，其中 m 和 n 是两个序列的长度
2. **填充边界**：第一行和第一列初始化为空位罚分的累积
3. **填充矩阵**：每个单元格取三个可能方向的最大值：
   - 对角线：匹配/错配得分
   - 向上：序列 1 插入空位
   - 向左：序列 2 插入空位
4. **回溯**：从右下角开始，根据箭头方向回溯到左上角，得到最优比对路径

### 得分规则

- 匹配：+2（默认）
- 错配：-1（默认）
- 空位：-2（默认）

## Web Worker 架构

为了解决长序列（>10,000 bp）计算时浏览器卡死的问题，项目采用了 Web Worker 架构：

### 工作原理

```
┌─────────────────────────────────────────────────┐
│  主线程 (UI)                                    │
│  ┌──────────┐    postMessage     ┌───────────┐  │
│  │  app.js  │ ─────────────────> │ worker.js │  │
│  │          │ <───────────────── │           │  │
│  └──────────┘    结果/进度       └───────────┘  │
│         ↑                                  │    │
│         │                                  │    │
│    渲染界面                         执行计算    │
│    更新进度条                       (可取消)    │
└─────────────────────────────────────────────────┘
```

### 优势

1. **非阻塞 UI**：计算在后台线程执行，用户可以正常交互
2. **实时进度**：每 5% 进度更新一次进度条
3. **可取消**：随时点击"取消"按钮终止计算
4. **智能调度**：短序列使用 Wasm 加速，长序列使用带进度的 JS 实现

### 消息类型

- `align` - 发送比对任务
- `cancel` - 取消当前计算
- `progress` - 进度更新 (0-100%)
- `result` - 计算完成，返回结果
- `error` - 计算出错
- `cancelled` - 已取消确认

## 技术栈

- **Rust** - 高性能算法实现
- **WebAssembly** - 浏览器端高性能执行
- **Web Worker** - 后台异步计算
- **wasm-bindgen** - Rust 与 JavaScript 交互
- **HTML5 / CSS3 / JavaScript** - 前端界面
- **Serde** - 数据序列化

## 许可证

MIT License
