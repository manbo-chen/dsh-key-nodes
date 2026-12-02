# dsh-key-nodes

把 DeepSeek Harness（`dsh`）里的某一轮对话标成**关键节点**，之后不用再一格格扫右侧导航的概括。

- 回复动作栏里的旗标负责标记。
- 被标记的那一轮末尾常显一条琥珀色标记条（`★ 关键节点`）——它在悬停才显示的动作行之外，滚动时一直看得见。
- 会话标题栏多一个 `★ N`：点开是**只有已标记轮次**的清单（轮次号 + 该轮提问与回复摘要），点一条直接跳过去；还没加载的老轮次会先自动往前翻页。

## 安装

```sh
dsh plugin add github:manbo-chen/dsh-key-nodes
```

装完在 **设置 → 插件** 里启用，然后刷新 Web 界面。

需要 DSH `0.2.2-rc.1` 或更新版本，且使用 Web 界面（`platform: web`）。

## 用法

1. 鼠标移到某条回复的动作栏（复制、反馈那一行），点旗标。
2. 这一轮末尾出现琥珀色标记条；动作行可见时旗标本身也变成琥珀色胶囊。
3. 点会话标题栏的 `★ N` 打开清单，点某一行跳过去。点标记条上的「取消标记」会清掉该轮的所有标记。

## 实现

纯客户端 bundle，注册到四个槽位：

| 槽位 | 条目 | 作用 |
| --- | --- | --- |
| `conversation.chat.assistant-actions` | 旗标 / 胶囊 | 标记与取消一条回复 |
| `conversation.chat.turnTail` | 琥珀色标记条 | 常显的标记本身 |
| `conversation.session.header.actions` | `★ N` | 打开标记清单 |
| `shell.overlay` | 浮层 | 清单本体（标题栏会裁切溢出，所以面板挂在全局浮层） |

标记按「会话 + 轮次 + 助手消息 id」记录，写在 Web 应用的本地存储里，刷新页面、重启应用都保留。**不写入会话记录**，所以不会随会话导出或分叉带走；清除站点数据会一并清掉。

清单里的摘要来自 `turnOutline` 会话投影——和 DSH 自带导航栏用的是同一份数据，所以读起来和原来那张卡片一致。

## 限制

- 右侧那排轮次导航条由 DSH 自带聊天界面绘制，没有插件槽位，本插件不改它。
- 跳转是 DOM 定位（`[data-conversation-scroll]` + `[data-chat-turn="N"]`），因为宿主没有给插件公开滚动接口。未加载的轮次会先调用最多 12 次 `loadOlder()` 往前翻页，之后放弃。
- 只支持 Web 界面。

## 文件

```
client.js          全部界面（槽位注册、浮层、存储）
index.js           Host 半边：空的 apply()，只用于让 `dsh plugin add` 能装上
cordis.patch.yml   bundle 行
locale/            插件页的中英文元数据
docs/DETAIL.md     插件详情页
icon.svg           图标
```

## 许可

MIT
