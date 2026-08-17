const api = require('../../api/index');

Page({
  data: {
    order: null,
    statusText: ''
  },

  onLoad(options) {
    this.orderId = options.id;
    this.loadDetail();
  },

  loadDetail() {
    if (!this.orderId) return;
    api.getOrderDetail(this.orderId)
      .then((res) => {
        const order = res.data;
        this.setData({
          order,
          statusText: this.statusText(order.status)
        });
      })
      .catch(() => {});
  },

  statusText(status) {
    const map = { 1: '待付款', 2: '待接单', 3: '已接单', 4: '派送中', 5: '已完成', 6: '已取消' };
    return map[status] || '未知状态';
  },

  // 支付
  pay() {
    wx.navigateTo({ url: `/pages/pay/pay?orderId=${this.orderId}&amount=${this.data.order.amount}` });
  },

  // 催单
  reminder() {
    api.reminderOrder(this.orderId).then(() => {
      wx.showToast({ title: '已催单', icon: 'success' });
    }).catch(() => {});
  },

  // 取消
  cancel() {
    wx.showModal({
      title: '提示',
      content: '确定取消该订单吗？',
      success: (res) => {
        if (res.confirm) {
          api.cancelOrder(this.orderId).then(() => this.loadDetail()).catch(() => {});
        }
      }
    });
  },

  // 再来一单
  again() {
    api.repetitionOrder(this.orderId).then(() => {
      wx.showToast({ title: '已加入购物车', icon: 'success' });
    }).catch(() => {});
  }
});
