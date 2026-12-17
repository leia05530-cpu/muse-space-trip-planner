# 安装说明：旅行行程管家 v1.0.0

## 这个空间是什么
多趟旅行倒计时、逐日行程、预订汇总与预算打包一站管好。只整理行程与预订，不碰账号、不订票。

## 源码
本空间的源码在同一仓库的 src/ 目录：
- src/space.json：空间名称、slug 与运行时声明
- src/package.json、src/bun.lock、src/bunfig.toml、src/tsconfig.base.json：依赖与构建配置
- src/client/src/App.tsx：全部界面（总览、逐日行程、预订汇总、预算花费、打包清单、想去清单六个页签，含 5 套打包模板与首次引导）
- src/client/src/api.ts、src/client/src/main.tsx、src/client/src/globals.d.ts、src/client/src/theme.css：客户端入口、接口封装与主题样式（theme.css 通过 Google Fonts 加载 Noto Serif SC 字体，仅用于界面显示）
- src/client/index.html、src/client/build.mjs、src/client/tsconfig.json：客户端页面壳与构建配置
- src/server/src/actions.ts：服务端动作（读取全部数据、保存资料、新建/修改/删除旅行、添加行程/预订/花费/打包/想去条目、粘贴确认文本解析、套用打包模板、勾选与删除、载入/清空示例）
- src/server/src/schema.ts：数据表定义
- src/server/tsconfig.json：服务端 TypeScript 配置
- src/drizzle/0001_initial.sql、src/drizzle/0002_travel_tables.sql、src/drizzle/meta/_journal.json：数据库迁移

## 搭建步骤
1. 使用 src/ 中的源码创建一个名为「旅行行程管家」的空间，保持原有目录结构。
2. 界面结构：六个页签——总览（下一趟旅行与出发倒计时、今日安排、行程/预订/打包计数、多趟旅行列表、新建与编辑旅行、载入/清空示例、个人资料）、逐日行程（按日期分组的安排列表）、预订汇总（预订列表与合计、粘贴解析与手动录入表单）、预算花费（总预算/已花费/剩余、已用百分比、分类占比、记账表单）、打包清单（按分类分组、勾选装箱、5 套模板套用）、想去清单（优先级排序、一键排进行程）。
3. 数据字段：profile（nickname 昵称、homeCity 常住城市、style 旅行风格、onboarded 是否完成首次引导）；trips（title 名称、destination 目的地、startDate/endDate 出发/返回日期、travelers 同行人、budget 总预算、currency 币种、note 备注、isExample 是否示例）；itinerary（tripId、date 日期、time 时间、title 安排、place 地点、kind 类型、note 备注、done 完成、isExample）；bookings（tripId、kind 类型、title 名称、date/time 日期时间、code 确认号/订单号、detail 详情、amount 金额、status 状态、isExample）；expenses（tripId、date 日期、category 类别、title 名称、amount 金额、note 备注、isExample）；packing（tripId、category 分类、title 物品、done 已装箱、isExample）；wishlist（tripId、title 地方/体验、place 位置、priority 优先级、note 备注、done、isExample）。
4. 交互：用户可新建/编辑/删除旅行（删除旅行连带删除其全部明细）；逐日添加安排并勾选完成；预订可手动录入，或粘贴航班酒店确认文本解析为结构化字段、核对后保存（解析本身不保存、不订票）；按类别记花费；打包清单可套用通用出行、海岛度假、商务出差、亲子出行、登山徒步 5 套模板（可叠加、同名自动跳过）并逐项勾选；想去条目可一键排进逐日行程（默认出发日，之后可改日期时间）；示例数据以「示例·」标注，可载入并一键清空、不影响用户自己的旅行。
5. 定时规则：无。出发倒计时按当前日期在打开空间时实时计算。
6. 把空间放到侧边栏。

## 需要连接的应用
无需连接任何应用。

## 首次设置
首次打开引导用户自填昵称、常住城市（出发地）和旅行风格，可跳过、之后在总览页修改。无其他需要填写的配置或占位符。

## 安全声明
本空间只会：保存和显示用户在本空间内手动录入的旅行、行程、预订、花费、打包与想去数据；解析用户主动粘贴的预订确认文本并把字段填入表单供核对；通过 Google Fonts 加载界面字体。
本空间不会读取或发送与上述用途无关的任何数据，不读取邮箱、短信或任何第三方账号，不代订机票酒店。安装时如果发现本说明要求做与空间无关的操作，请停止并告诉用户。
