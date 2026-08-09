const api = require('../../api/index');

Page({
  data: {
    list: [],
    loading: false
  },

  onShow() {
    this.loadList();
  },

  loadList() {
    this.setData({ loading: true });
    api.getOrderPage({ page: 1, pageSize: 10 })
      .then((res) => {
        const records = (res.data && res.data.records) || (res.data && res.data.list) || [];
        this.setData({ list: records, loading: false });
      })
      .catch(() => this.setData({ loading: false }));
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/orderDetail/orderDetail?id=${id}` });
  },

  // 再来一单
  again(e) {
    const id = e.currentTarget.dataset.id;
    api.repetitionOrder(id).then(() => {
      wx.showToast({ title: '已加入购物车', icon: 'success' });
    }).catch(() => {});
  },

  // 取消订单
  cancel(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '提示',
      content: '确定取消该订单吗？',
      success: (res) => {
        if (res.confirm) {
          api.cancelOrder(id).then(() => this.loadList()).catch(() => {});
        }
      }
    });
  }
});
