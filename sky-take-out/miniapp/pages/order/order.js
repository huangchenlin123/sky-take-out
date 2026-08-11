const api = require('../../api/index');

Page({
  data: {
    address: null,
    cartList: [],
    total: '0.00',
    deliveryFee: 6,
    submitDisabled: false
  },

  onShow() {
    this.loadCart();
    this.loadDefaultAddress();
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
      .catch(() => this.setData({ cartList: [] }));
  },

  loadDefaultAddress() {
    api.getDefaultAddress()
      .then((res) => this.setData({ address: res.data }))
      .catch(() => this.setData({ address: null }));
  },

  chooseAddress() {
    wx.navigateTo({ url: '/pages/address/address' });
  },

  goPaySuccess() {
    wx.redirectTo({ url: '/pages/paySuccess/paySuccess' });
  },

  submit() {
    if (this.data.cartList.length === 0) {
      wx.showToast({ title: '购物车为空', icon: 'none' });
      return;
    }
    if (!this.data.address) {
      wx.showToast({ title: '请选择收货地址', icon: 'none' });
      return;
    }
    if (this.data.submitDisabled) return;
    this.setData({ submitDisabled: true });

    const order = {
      addressBookId: this.data.address.id,
      payMethod: 1,
      remark: '',
      tablewareStatus: 1
    };

    api.submitOrder(order)
      .then((res) => {
        wx.showToast({ title: '下单成功', icon: 'success' });
        const data = res.data || {};
        const orderNumber = data.orderNumber;
        setTimeout(() => {
          if (orderNumber) {
            wx.redirectTo({ url: `/pages/pay/pay?orderNumber=${orderNumber}&amount=${this.data.total}` });
          } else {
            wx.redirectTo({ url: '/pages/paySuccess/paySuccess' });
          }
        }, 500);
      })
      .catch(() => this.setData({ submitDisabled: false }));
  }
});
