# 管理端订单搜索功能设计

日期:2026-08-14

## 背景与问题

管理端 `/admin/order/search` 接口存在未完成代码(未提交),当前存在以下问题:

1. **编译错误**:`OrderService.search` 声明返回 `void`,实现里却 `return new PageResult(...)`
2. **编译错误**:实现里调用 `orderMapper.search(...)`,但 `OrderMapper` 无该方法
3. **逻辑错误**:实现用 `BaseContext.getCurrentId()`(管理端存的是 employeeId)当 userId 过滤订单
4. **数据缺失**:Controller 丢弃 service 返回值,`Result.success()` 空返回,前端拿不到数据
5. **无搜索条件**:接口只接收 `pageNumber/pageSize`,不支持按订单号/手机号/状态/时间段搜索

## 方案(用户已确认:方案 A)

复用现有底层能力,零新增 Mapper 方法:

- `OrderMapper.xml` 的 `pageQuery` 已支持按 `number`(模糊)、`phone`(模糊)、`status`、`beginTime`、`endTime` 动态过滤
- `OrdersPageQueryDTO` 已含上述全部字段

### 接口设计

```
GET /admin/order/search?page=&pageSize=&number=&phone=&status=&beginTime=&endTime=
```

- 入参:`OrdersPageQueryDTO`(不带 userId,管理端搜全部订单)
- 出参:`Result<PageResult>`,records 为 `List<OrderVO>`(含 `orderDetailList` 明细、`orderDishes` 菜品摘要)

### 改动文件(3 个)

| 文件 | 改动 |
|------|------|
| `controller/admin/OrderController.java` | 重写 `search`:`@GetMapping("/search")` 接收 `OrdersPageQueryDTO`,返回 `Result.success(pageResult)`;清理无用 import |
| `service/OrderService.java` | `search` 签名改为 `PageResult search(OrdersPageQueryDTO ordersPageQueryDTO)` |
| `service/impl/OrderServiceImpl.java` | 重写 `search`:PageHelper 分页 + `orderMapper.pageQuery(dto)` + 转 OrderVO 并填充明细/摘要;抽取与 `pageQuery4User` 重复的转换逻辑为私有方法 |

用户端接口(`/user/order/*`)不受影响。
