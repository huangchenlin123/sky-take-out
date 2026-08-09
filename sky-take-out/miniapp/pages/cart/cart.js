const api = require('../../api/index');
const app = getApp();

Page({
  data: {
    cartList: [],
    total: '0.00'
  },

  onShow() {
    this.loadCart();
  },

  loadCart() {
    api.getShoppingCartList()
      .then((res) => {
        const cartList = res.data || [];
        let total = 0;
        cartList.forEach((item) => {
          total += (item.amount || 0) * (item.number || 0);
        });
        this.setData({ cartList, total: total.toFixed(2) });
      })
      .catch(() => this.setData({ cartList: [], total: '0.00' }));
  },

  // 加购
  addOne(e) {
    const item = e.currentTarget.dataset.item;
    const data = item.dishId
      ? { dishId: item.dishId, number: 1 }
      : { setmealId: item.setmealId, number: 1 };
    api.addShoppingCart(data).then(() => this.loadCart()).catch(() => {});
  },

  // 清空
  clearCart() {
    wx.showModal({
      title: '提示',
      content: '确定清空购物车吗？',
      success: (res) => {
        if (res.confirm) {
          api.clearShoppingCart()
            .then(() => this.loadCart())
            .catch(() => {});
        }
      }
    });
  },

  // 去下单
  goOrder() {
    if (this.data.cartList.length === 0) {
      wx.showToast({ title: '购物车为空', icon: 'none' });
      return;
    }
    wx.navigateTo({ url: '/pages/order/order' });
  },

  // 返回首页点餐
  goBack() {
    wx.reLaunch({ url: '/pages/index/index' });
  }
});
