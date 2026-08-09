const api = require('../../api/index');
const app = getApp();

Page({
  data: {
    shopStatus: 1,        // 1 营业中 0 打烊
    categories: [],       // 左侧分类
    activeIndex: 0,       // 当前选中分类下标
    dishList: [],         // 右侧菜品/套餐
    cartCount: 0,         // 购物车数量
    cartTotal: '0.00',    // 购物车总价
    detailDish: null,     // 菜品详情弹层数据
    showDetail: false,
    loading: false
  },

  onLoad() {
    this.checkLogin();
  },

  onShow() {
    if (app.globalData.token) {
      this.loadCart();
    }
  },

  // ---------- 登录 ----------
  checkLogin() {
    // 静默登录：复用 app.js 公共方法，登录成功后再初始化数据
    app.login()
      .then(() => this.init())
      .catch(() => {});
  },

  // ---------- 初始化 ----------
  init() {
    this.getShopStatus();
    this.getCategories();
    this.loadCart();
  },

  getShopStatus() {
    api.getShopStatus()
      .then((res) => this.setData({ shopStatus: res.data }))
      .catch(() => {});
  },

  getCategories() {
    api.getCategoryList()
      .then((res) => {
        const categories = res.data || [];
        this.setData({ categories });
        if (categories.length > 0) {
          this.loadCategoryData(0);
        }
      })
      .catch(() => {});
  },

  // ---------- 分类切换（核心） ----------
  onCategoryTap(e) {
    const index = e.currentTarget.dataset.index;
    if (index === this.data.activeIndex) return;
    this.loadCategoryData(index);
  },

  loadCategoryData(index) {
    const category = this.data.categories[index];
    if (!category) return;
    this.setData({ activeIndex: index, dishList: [], loading: true });
    // type 1 = 菜品分类，type 2 = 套餐分类
    const promise = category.type === 2
      ? api.getSetmealList(category.id)
      : api.getDishList(category.id);
    promise
      .then((res) => this.setData({ dishList: res.data || [], loading: false }))
      .catch(() => this.setData({ loading: false }));
  },

  // ---------- 购物车 ----------
  loadCart() {
    api.getShoppingCartList()
      .then((res) => {
        const cartList = res.data || [];
        let count = 0;
        let total = 0;
        cartList.forEach((item) => {
          const n = item.number || 0;
          count += n;
          total += (item.amount || 0) * n;
        });
        this.setData({ cartCount: count, cartTotal: total.toFixed(2) });
      })
      .catch(() => {});
  },

  // ---------- 菜品详情弹层 ----------
  onDishTap(e) {
    const dish = this.data.dishList[e.currentTarget.dataset.index];
    if (!dish) return;
    // 套餐：拉取包含的菜品列表
    if (dish.type === 2) {
      api.getSetmealDishById(dish.id)
        .then((res) => {
          dish.setmealDishes = res.data || [];
          this.setData({ detailDish: dish, showDetail: true });
        })
        .catch(() => this.setData({ detailDish: dish, showDetail: true }));
    } else {
      this.setData({ detailDish: dish, showDetail: true });
    }
  },

  onCloseDetail() {
    this.setData({ showDetail: false });
  },

  noop() {},

  // 加购（后端购物车接口实现后生效）
  addToCart(e) {
    const dish = e.currentTarget.dataset.dish;
    const data = dish.type === 2
      ? { setmealId: dish.id, number: 1 }
      : { dishId: dish.id, number: 1 };
    api.addShoppingCart(data)
      .then(() => this.loadCart())
      .catch(() => {});
  },

  // 去购物车
  goCart() {
    wx.navigateTo({ url: '/pages/cart/cart' });
  },

  onPullDownRefresh() {
    this.getShopStatus();
    this.getCategories();
    this.loadCart();
    wx.stopPullDownRefresh();
  }
});
