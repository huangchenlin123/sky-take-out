package com.sky.service.impl;

import com.alibaba.fastjson.JSON;
import com.alibaba.fastjson.JSONObject;
import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import com.sky.constant.MessageConstant;
import com.sky.context.BaseContext;
import com.sky.dto.OrdersPageQueryDTO;
import com.sky.dto.OrdersPaymentDTO;
import com.sky.dto.OrdersRejectionDTO;
import com.sky.dto.OrdersSubmitDTO;
import com.sky.entity.AddressBook;
import com.sky.entity.OrderDetail;
import com.sky.entity.Orders;
import com.sky.entity.ShoppingCart;
import com.sky.entity.User;
import com.sky.exception.AddressBookBusinessException;
import com.sky.exception.OrderBusinessException;
import com.sky.exception.ShoppingCartBusinessException;
import com.sky.mapper.AddressBookMapper;
import com.sky.mapper.OrderMapper;
import com.sky.mapper.OrderDetailMapper;
import com.sky.mapper.ShoppingCartMapper;
import com.sky.mapper.UserMapper;
import com.sky.result.PageResult;
import com.sky.service.OrderService;
import com.sky.utils.BaiduMapUtil;
import com.sky.utils.WeChatPayUtil;
import com.sky.vo.OrderPaymentVO;
import com.sky.vo.OrderStatisticsVO;
import com.sky.vo.OrderSubmitVO;
import com.sky.vo.OrderVO;
import com.sky.websocket.WebSocketServer;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class OrderServiceImpl implements OrderService {

    @Autowired
    private OrderMapper orderMapper;
    @Autowired
    private OrderDetailMapper orderDetailMapper;
    @Autowired
    private AddressBookMapper addressBookMapper;
    @Autowired
    private ShoppingCartMapper shoppingCartMapper;
    @Autowired
    private UserMapper userMapper;
    @Autowired
    private WeChatPayUtil weChatPayUtil;
    @Autowired
    private BaiduMapUtil baiduMapUtil;
    @Autowired
    private WebSocketServer webSocketServer;


    // 店铺地址与配送范围，从配置文件读取
    @Value("${sky.shop.address}")
    private String shopAddress;
    @Value("${sky.shop.max-delivery-distance:5000}")
    private Integer maxDeliveryDistance;

    @Override
    @Transactional
    public OrderSubmitVO submitOrder(OrdersSubmitDTO ordersSubmitDTO) {
        // 1. 校验地址簿存在
        AddressBook addressBook = addressBookMapper.getById(ordersSubmitDTO.getAddressBookId());
        if (addressBook == null){
            throw new AddressBookBusinessException(MessageConstant.ADDRESS_BOOK_IS_NULL);
        }
        // 2. 校验收货地址完整，避免拿空地址调用百度地图
        String userAddress = addressBook.getDetail();
        if (userAddress == null || userAddress.trim().isEmpty()){
            throw new OrderBusinessException("收货地址不完整，请完善后再下单");
        }

        Long userId = BaseContext.getCurrentId();
        // 3. 校验购物车非空
        ShoppingCart shoppingCart = new ShoppingCart();
        shoppingCart.setUserId(userId);
        List<ShoppingCart> shoppingCartList = shoppingCartMapper.list(shoppingCart);
        if (shoppingCartList == null || shoppingCartList.isEmpty()){
            throw new ShoppingCartBusinessException(MessageConstant.SHOPPING_CART_IS_NULL);
        }

        // 4. 校验配送距离：店铺与收货地址需在配送范围内（百度地图API）
        String shopLngLat = baiduMapUtil.getCoordinate(shopAddress);
        String userLngLat = baiduMapUtil.getCoordinate(userAddress);
        if (shopLngLat == null || userLngLat == null) {
            throw new OrderBusinessException("地址解析失败，请检查地址是否详细");
        }
        Long distance = baiduMapUtil.calculateDrivingDistance(shopLngLat, userLngLat);
        if (distance == null) {
            throw new OrderBusinessException("距离计算异常，请稍后重试");
        }
        if (distance > maxDeliveryDistance) {
            throw new OrderBusinessException("当前收货地址超出配送范围（" + (maxDeliveryDistance / 1000) + "公里内），请修改地址");
        }

        // 补齐 int 字段默认值，避免 BeanUtils 将 null 解包到 int 触发 NPE
        if (ordersSubmitDTO.getPackAmount() == null) ordersSubmitDTO.setPackAmount(0);
        if (ordersSubmitDTO.getTablewareNumber() == null) ordersSubmitDTO.setTablewareNumber(0);
        // 配送/餐具状态补齐默认值，避免 INSERT null 到 NOT NULL 列（delivery_status/tableware_status 默认 1）
        if (ordersSubmitDTO.getDeliveryStatus() == null) ordersSubmitDTO.setDeliveryStatus(1);
        if (ordersSubmitDTO.getTablewareStatus() == null) ordersSubmitDTO.setTablewareStatus(1);

        Orders orders = new Orders();
        BeanUtils.copyProperties(ordersSubmitDTO, orders);
        orders.setOrderTime(LocalDateTime.now());
        orders.setPayStatus(Orders.UN_PAID);
        orders.setStatus(Orders.PENDING_PAYMENT);
        orders.setNumber(String.valueOf(System.currentTimeMillis()) + ThreadLocalRandom.current().nextInt(1000, 9999));
        orders.setPhone(addressBook.getPhone());
        orders.setConsignee(addressBook.getConsignee());
        orders.setUserId(userId);
        orders.setAddress(addressBook.getProvinceName() + addressBook.getCityName() + addressBook.getDistrictName() + addressBook.getDetail());

        // 后端计算订单总金额（覆盖前端传值，防篡改）
        BigDecimal totalAmount = shoppingCartList.stream()
                .map(c -> c.getAmount().multiply(BigDecimal.valueOf(c.getNumber())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        orders.setAmount(totalAmount);

        orderMapper.insert(orders);

        ArrayList<OrderDetail> orderDetailList = new ArrayList<>();
        for (ShoppingCart cart : shoppingCartList) {
            OrderDetail orderDetail = new OrderDetail();
            BeanUtils.copyProperties(cart, orderDetail);
            orderDetail.setOrderId(orders.getId());
            orderDetailList.add(orderDetail);
        }
        orderDetailMapper.insertBatch(orderDetailList);

        shoppingCartMapper.deleteByUserId(userId);

        OrderSubmitVO orderSubmitVO = OrderSubmitVO.builder()
                .id(orders.getId())
                .orderNumber(orders.getNumber())
                .orderAmount(orders.getAmount())
                .orderTime(orders.getOrderTime())
                .build();
        return orderSubmitVO;
    }

    /**
     * 订单支付
     *
     * @param ordersPaymentDTO
     * @return
     */
    @Override
    public OrderPaymentVO payment(OrdersPaymentDTO ordersPaymentDTO) throws Exception {
        // 当前登录用户id
        Long userId = BaseContext.getCurrentId();
        User user = userMapper.getById(userId);

        /*//调用微信支付接口，生成预支付交易单
        JSONObject jsonObject = weChatPayUtil.pay(
                ordersPaymentDTO.getOrderNumber(), //商户订单号
                new BigDecimal(0.01), //支付金额，单位 元
                "苍穹外卖订单", //商品描述
                user.getOpenid() //微信用户的openid
        );*/
        JSONObject jsonObject = new JSONObject();

        if (jsonObject.getString("code") != null && jsonObject.getString("code").equals("ORDERPAID")) {
            throw new OrderBusinessException("该订单已支付");
        }

        OrderPaymentVO vo = jsonObject.toJavaObject(OrderPaymentVO.class);
        vo.setPackageStr(jsonObject.getString("package"));

        return vo;
    }

    /**
     * 支付成功，修改订单状态
     *
     * @param outTradeNo
     */
    @Override
    public void paySuccess(String outTradeNo) {

        // 根据订单号查询订单
        Orders ordersDB = orderMapper.getByNumber(outTradeNo);

        // 根据订单id更新订单的状态、支付方式、支付状态、结账时间
        Orders orders = Orders.builder()
                .id(ordersDB.getId())
                .status(Orders.TO_BE_CONFIRMED)
                .payStatus(Orders.PAID)
                .checkoutTime(LocalDateTime.now())
                .build();

        orderMapper.update(orders);


        Map map = new HashMap();
        map.put("type",1);
        map.put("orderId",ordersDB
                .getId());
        map.put("content","订单号:" + outTradeNo);
        String json = JSON.toJSONString(map);
        webSocketServer.sendToAllClient(json);
    }

    @Override
    public PageResult pageQuery4User(int pageNumber, int pageSize, Integer status) {
        PageHelper.startPage(pageNumber, pageSize);
        OrdersPageQueryDTO ordersPageQueryDTO = new OrdersPageQueryDTO();
        ordersPageQueryDTO.setUserId(BaseContext.getCurrentId());
        ordersPageQueryDTO.setStatus(status);
        Page<Orders> page = orderMapper.pageQuery(ordersPageQueryDTO);
        return new PageResult(page.getTotal(), toOrderVOList(page.getResult()));
    }

    @Override
    public OrderVO getOrderVO(Long id) {
        // 1. 查询订单主表
        Orders orders = orderMapper.getById(id);
        // 2. 查询订单明细
        List<OrderDetail> orderDetails = orderDetailMapper.getByOrderId(id);
        // 3. 复制订单信息到 VO
        OrderVO orderVO = new OrderVO();
        BeanUtils.copyProperties(orders, orderVO);
        // 4. 设置明细列表
        orderVO.setOrderDetailList(orderDetails);
        return orderVO;
    }

    @Override
    public void cancel(Long id) {
        // 1. 查询订单，校验存在性
        Orders ordersDB = orderMapper.getById(id);
        if (ordersDB == null) {
            throw new OrderBusinessException("订单不存在");
        }
        // 2. 校验订单归属当前用户
        if (!ordersDB.getUserId().equals(BaseContext.getCurrentId())) {
            throw new OrderBusinessException("无权操作该订单");
        }
        // 3. 仅待付款订单可取消
        if (ordersDB.getStatus() != Orders.PENDING_PAYMENT && ordersDB.getStatus() != Orders.TO_BE_CONFIRMED) {
            throw new OrderBusinessException("订单当前状态不可取消");
        }
        // 4. 更新订单为已取消
        Orders orders = Orders.builder()
                .id(id)
                .status(Orders.CANCELLED)
                .cancelReason("用户取消")
                .cancelTime(LocalDateTime.now())
                .build();
        orderMapper.update(orders);
    }

    @Override
    public void again(Long id) {
        // 1. 校验订单存在
        Orders orders = orderMapper.getById(id);
        if (orders == null) {
            throw new OrderBusinessException("订单不存在");
        }
        // 2. 校验订单明细非空
        List<OrderDetail> orderDetailList = orderDetailMapper.getByOrderId(id);
        if (orderDetailList == null || orderDetailList.size() == 0) {
            throw new OrderBusinessException("该订单无可再来一单的商品");
        }
        // 3. 将明细加回当前用户购物车
        Long userId = BaseContext.getCurrentId();
        for (OrderDetail orderDetail : orderDetailList) {
            ShoppingCart shoppingCart = ShoppingCart.builder()
                    .name(orderDetail.getName())
                    .image(orderDetail.getImage())
                    .userId(userId)
                    .dishId(orderDetail.getDishId())
                    .setmealId(orderDetail.getSetmealId())
                    .dishFlavor(orderDetail.getDishFlavor())
                    .number(orderDetail.getNumber())
                    .amount(orderDetail.getAmount())
                    .createTime(LocalDateTime.now())
                    .build();
            shoppingCartMapper.insert(shoppingCart);
        }
    }

    /**
     * 客户催单:校验订单存在后,通过 WebSocket 向管理端推送催单消息
     *
     * @param id 订单id
     */
    @Override
    public void reminder(Long id) {
        // 1. 查询订单并校验存在性
        Orders ordersDB = orderMapper.getById(id);
        if (ordersDB == null) {
            throw new OrderBusinessException("订单不存在");
        }
        // 2. 通过 WebSocket 向管理端推送催单消息(type=2 表示催单)
        Map<String, Object> map = new HashMap<>();
        map.put("type", 2);
        map.put("orderId", id);
        map.put("content", "订单号:" + ordersDB.getNumber());
        String json = JSON.toJSONString(map);
        webSocketServer.sendToAllClient(json);
    }

    /**
     * 管理端订单搜索:按传入条件分页查询全部订单(不带 userId 过滤)
     */
    @Override
    public PageResult search(OrdersPageQueryDTO ordersPageQueryDTO) {
        // 1. 开启分页并查询订单
        PageHelper.startPage(ordersPageQueryDTO.getPage(), ordersPageQueryDTO.getPageSize());
        Page<Orders> page = orderMapper.pageQuery(ordersPageQueryDTO);
        // 2. 转 VO 并填充菜品明细后返回分页结果
        return new PageResult(page.getTotal(), toOrderVOList(page.getResult()));
    }

    /**
     * 管理端订单状态统计:统计全部订单中待接单、待派送、派送中的数量
     */
    @Override
    public OrderStatisticsVO getStatistics() {
        // 1. 分别统计三个关键状态的数量
        Integer toBeConfirmed = orderMapper.countByStatus(Orders.TO_BE_CONFIRMED);
        Integer confirmed = orderMapper.countByStatus(Orders.CONFIRMED);
        Integer deliveryInProgress = orderMapper.countByStatus(Orders.DELIVERY_IN_PROGRESS);
        // 2. 组装统计结果
        OrderStatisticsVO orderStatisticsVO = new OrderStatisticsVO();
        orderStatisticsVO.setToBeConfirmed(toBeConfirmed);
        orderStatisticsVO.setConfirmed(confirmed);
        orderStatisticsVO.setDeliveryInProgress(deliveryInProgress);
        return orderStatisticsVO;
    }

    /**
     * 管理端查看订单详情:返回订单信息、菜品明细与菜品摘要
     */
    @Override
    public OrderVO getOrderDetailForAdmin(Long id) {
        // 1. 查询订单并校验存在性
        Orders orders = orderMapper.getById(id);
        if (orders == null) {
            throw new OrderBusinessException("订单不存在");
        }
        // 2. 查询订单明细
        List<OrderDetail> orderDetails = orderDetailMapper.getByOrderId(id);
        // 3. 复制订单信息到 VO
        OrderVO orderVO = new OrderVO();
        BeanUtils.copyProperties(orders, orderVO);
        // 4. 填充菜品明细与菜品摘要
        orderVO.setOrderDetailList(orderDetails);
        orderVO.setOrderDishes(buildOrderDishes(orderDetails));
        return orderVO;
    }

    /**
     * 商家接单:将待接单订单置为已接单,并记录接单时间
     */
    @Override
    public void confirm(Long id) {
        // 1. 查询订单并校验存在性
        Orders ordersDB = orderMapper.getById(id);
        if (ordersDB == null) {
            throw new OrderBusinessException("订单不存在");
        }
        // 2. 仅待接单订单可确认
        if (!ordersDB.getStatus().equals(Orders.TO_BE_CONFIRMED)) {
            throw new OrderBusinessException("订单当前状态不可确认");
        }
        // 3. 更新订单为已接单,并记录接单时间
        Orders orders = Orders.builder()
                .id(id)
                .status(Orders.CONFIRMED)
                .confirmTime(LocalDateTime.now())
                .build();
        orderMapper.update(orders);
    }

    /**
     * 商家拒绝接单:将待接单订单置为已取消,并记录拒绝原因
     */
    @Override
    public void rejection(OrdersRejectionDTO ordersRejectionDTO) {
        // 1. 查询订单并校验存在性
        Orders ordersDB = orderMapper.getById(ordersRejectionDTO.getId());
        if (ordersDB == null) {
            throw new OrderBusinessException("订单不存在");
        }
        // 2. 仅待接单订单可拒绝
        if (!ordersDB.getStatus().equals(Orders.TO_BE_CONFIRMED)) {
            throw new OrderBusinessException("订单当前状态不可拒绝");
        }
        // 3. 更新订单为已取消,并记录拒绝原因
        Orders orders = Orders.builder()
                .id(ordersDB.getId())
                .status(Orders.CANCELLED)
                .rejectionReason(ordersRejectionDTO.getRejectionReason())
                .cancelTime(LocalDateTime.now())
                .build();
        orderMapper.update(orders);
    }

    @Override
    public void admincancel(Long id) {
        Orders ordersDB = orderMapper.getById(id);
        if (ordersDB == null) {
            throw new OrderBusinessException("订单不存在");
        }
        if (ordersDB.getStatus().equals(Orders.DELIVERY_IN_PROGRESS) || ordersDB.getStatus().equals(Orders.COMPLETED) || ordersDB.getStatus().equals(Orders.CANCELLED)) {
            throw new OrderBusinessException("订单当前状态不可取消");
        }
        Orders orders = Orders.builder()
                .id(id)
                .status(Orders.CANCELLED)
                .cancelReason("管理员取消")
                .cancelTime(LocalDateTime.now())
                .build();
        orderMapper.update(orders);
    }

    @Override
    public void delivery(Long id) {
        Orders ordersDB = orderMapper.getById(id);
        if (ordersDB == null) {
            throw new OrderBusinessException("订单不存在");
        }
        if (!ordersDB.getStatus().equals(Orders.CONFIRMED)) {
            throw new OrderBusinessException("订单当前状态不可派送");
        }
        Orders orders = Orders.builder()
                .id(id)
                .status(Orders.DELIVERY_IN_PROGRESS)
                .deliveryTime(LocalDateTime.now())
                .build();
        orderMapper.update(orders);
    }

    @Override
    public void complete(Long id) {
        Orders orders = orderMapper.getById(id);
        if (orders == null) {
            throw new OrderBusinessException("订单不存在");
        }
        if (!orders.getStatus().equals(Orders.DELIVERY_IN_PROGRESS)) {
            throw new OrderBusinessException("订单当前状态不可完成");
        }
        Orders order = Orders.builder()
                .id(id)
                .status(Orders.COMPLETED)
                .completeTime(LocalDateTime.now())
                .build();
        // 更新的是新建的 order(含 status=已完成、completeTime),而非数据库原对象 orders
        orderMapper.update(order);
    }


    /**
     * 将订单列表转换为 VO 列表,并填充菜品明细与菜品摘要
     * @param ordersList 订单列表(可能为空)
     * @return VO 列表,空订单列表返回空集合
     */
    private List<OrderVO> toOrderVOList(List<Orders> ordersList) {
        List<OrderVO> list = new ArrayList<>();
        if (ordersList == null || ordersList.size() == 0) {
            return list;
        }
        for (Orders orders : ordersList) {
            Long id = orders.getId();
            List<OrderDetail> orderDetails = orderDetailMapper.getByOrderId(id);
            OrderVO orderVO = new OrderVO();
            BeanUtils.copyProperties(orders, orderVO);
            orderVO.setOrderDetailList(orderDetails);
            // 拼装菜品摘要,如:宫保鸡丁*2;米饭*1;
            orderVO.setOrderDishes(buildOrderDishes(orderDetails));
            list.add(orderVO);
        }
        return list;
    }

    /**
     * 拼装菜品摘要,如:宫保鸡丁*2;米饭*1;
     * @param orderDetails 订单明细(可能为空)
     * @return 菜品摘要字符串
     */
    private String buildOrderDishes(List<OrderDetail> orderDetails) {
        StringBuilder orderDishes = new StringBuilder();
        if (orderDetails != null) {
            for (OrderDetail orderDetail : orderDetails) {
                orderDishes.append(orderDetail.getName())
                        .append("*")
                        .append(orderDetail.getNumber())
                        .append(";");
            }
        }
        return orderDishes.toString();
    }

}

