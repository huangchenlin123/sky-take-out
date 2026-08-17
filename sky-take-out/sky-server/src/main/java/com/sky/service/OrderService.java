package com.sky.service;

import com.sky.dto.OrdersPageQueryDTO;
import com.sky.dto.OrdersPaymentDTO;
import com.sky.dto.OrdersRejectionDTO;
import com.sky.dto.OrdersSubmitDTO;
import com.sky.result.PageResult;
import com.sky.vo.OrderPaymentVO;
import com.sky.vo.OrderStatisticsVO;
import com.sky.vo.OrderSubmitVO;
import com.sky.vo.OrderVO;

public interface OrderService {
    OrderSubmitVO submitOrder(OrdersSubmitDTO ordersSubmitDTO);

    OrderPaymentVO payment(OrdersPaymentDTO ordersPaymentDTO) throws Exception;

    void paySuccess(String outTradeNo);


    PageResult pageQuery4User(int page, int pageSize, Integer status);



    OrderVO getOrderVO(Long id);

    void cancel(Long id);

    void again(Long id);

    /**
     * 客户催单:校验订单存在后,通过 WebSocket 向管理端推送催单消息
     * @param id 订单id
     */
    void reminder(Long id);


    /**
     * 管理端订单搜索:按订单号/手机号/状态/时间段分页查询全部订单
     * @param ordersPageQueryDTO 搜索条件
     * @return 分页结果,records 为 List<OrderVO>
     */
    PageResult search(OrdersPageQueryDTO ordersPageQueryDTO);

    /**
     * 管理端各状态订单数量统计(待接单/待派送/派送中)
     * @return 各状态订单数量
     */
    OrderStatisticsVO getStatistics();

    OrderVO getOrderDetailForAdmin(Long id);

    void confirm(Long id);

    void rejection(OrdersRejectionDTO ordersRejectionDTO);

    void admincancel(Long id);

    void delivery(Long id);

    void complete(Long id);
}
