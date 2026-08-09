const api = require('../../api/index');

Page({
  data: {
    dish: null
  },

  onLoad(options) {
    // 从首页传入菜品数据（JSON 字符串）
    if (options.dish) {
      try {
        this.setData({ dish: JSON.parse(decodeURIComponent(options.dish)) });
      } catch (e) {}
    }
  },

  addToCart() {
    const dish = this.data.dish;
    if (!dish) return;
    const data = dish.type === 2
      ? { setmealId: dish.id, number: 1 }
      : { dishId: dish.id, number: 1 };
    api.addShoppingCart(data)
      .then(() => wx.showToast({ title: '已加入购物车', icon: 'success' }))
      .catch(() => {});
  }
});
