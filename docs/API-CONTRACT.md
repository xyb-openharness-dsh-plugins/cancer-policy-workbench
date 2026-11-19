# API 合同

- 宿主前缀：`/api/cancer-policy/api`；独立启动：`/api`。鉴权由宿主 `connection.requestRejection` 处理，不因 loopback 跳过。
- 请求体 ≤64KB；JSON 解析失败 400 可读错误；服务端错误 500 + `detail`，不裸 throw。
- 响应 `content-type: application/json; charset=utf-8`，`cache-control: no-store`。

## GET

| 路径 | 返回 | 说明 |
| --- | --- | --- |
| `/health` | `{ok,version,apiVersion,capabilities}` | 能力含 `bootstrap/profile/health/write/trials/data-dir` |
| `/bootstrap` | 读模型（见 SCHEMA） | 全量档案+政策+药品+细则+试验快照 |
| `/data-dir` | `{dir}` | 当前资料目录 |
| `/trials?keyword=` | `{available,total,snapshotDate,records,honestyNote}` | 快照不可用时 `available:false` + reason，不写零结果 |

## POST

| 路径 | body | 返回 | 校验 |
| --- | --- | --- | --- |
| `/subjects` | `{name,facts}` | `{profileKey}` | name 非空；写 `subjects(is_demo=0)` + facts |
| `/subjects/{key}/facts` | `{facts}` | `{profileKey,updated}` | 档案存在；upsert |
| `/subjects/{key}/entries` | `{kind,date,title,text,private}` | `{id}` | kind ∈ 8 类；title 非空 |
| `/subjects/{key}/applications` | `{targetKey,targetType,title,status,startedOn,dueOn,note,private}` | `{id}` | status 7 种；targetType policy/aid |
| `/applications/{id}` | `{status,dueOn,note,private}` | `{id,status}` | 申请存在 |
| `/privacy` | `{profileKey,kind,id,private}` | `{id,private}` | kind entry/application；记录属于该档案 |
| `/saved` | `{profileKey,kind,key,saved}` | `{profileKey,kind,key,saved}` | kind policy/trial |
| `/data-dir` | `{dir}` | `{dir,previous}` | 绝对路径、真实目录、可写、非主目录/桌面/下载根/tmp/源码目录；写 `data-root.json` 指针 |

## 错误示例

```json
{ "error": "create profile failed", "detail": "档案名称不能为空" }
```

## 双形态

`dsh/index.js` 与 `scripts/dev-server.mjs` 共用 `dsh/services.js:createServices`；只改一处会导致“本地能写、装机 404”。
