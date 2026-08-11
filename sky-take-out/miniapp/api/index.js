// 后端接口封装（与 sky-take-out 后端一一对应）
const { request } = require('../utils/request');

module.exports = {
  // ---------- 用户 ----------
  userLogin: (data) => request({ url: '/user/user/login', method: 'POST', data }),

  // ---------- 店铺 ----------
  getShopStatus: () => request({ url: '/user/shop/status' }),

  // ---------- 分类 ----------
  getCategoryList: () => request({ url: '/user/category/list' }),

  // ---------- 菜品 / 套餐 ----------
  getDishList: (categoryId) => request({ url: '/user/dish/list', data: { categoryId } }),
  getSetmealList: (categoryId) => request({ url: '/user/setmeal/list', data: { categoryId } }),
  getSetmealDishById: (id) => request({ url: `/user/setmeal/dish/${id}` }),

  // ---------- 购物车 ----------
  getShoppingCartList: () => request({ url: '/user/shoppingCart/list' }),
  addShoppingCart: (data) => request({ url: '/user/shoppingCart/add', method: 'POST', data }),
  subShoppingCart: (data) => request({ url: '/user/shoppingCart/sub', method: 'POST', data }),
  clearShoppingCart: () => request({ url: '/user/shoppingCart/clean', method: 'DELETE' }),

  // ---------- 地址簿 ----------
  getAddressList: () => request({ url: '/user/addressBook/list' }),
  addAddress: (data) => request({ url: '/user/addressBook', method: 'POST', data }),
  editAddress: (data) => request({ url: '/user/addressBook', method: 'PUT', data }),
  getAddressById: (id) => request({ url: `/user/addressBook/${id}` }),
  // 后端 @DeleteMapping 从 query 取 id，而 wx.request 对 DELETE 的 data 作为请求体，故显式拼接 URL
  deleteAddress: (id) => request({ url: `/user/addressBook?id=${id}`, method: 'DELETE' }),
  getDefaultAddress: () => request({ url: '/user/addressBook/default' }),
  setDefaultAddress: (data) => request({ url: '/user/addressBook/default', method: 'PUT', data }),

  // ---------- 订单（需后端实现） ----------
  submitOrder: (data) => request({ url: '/user/order/submit', method: 'POST', data }),
  getOrderPage: (data) => request({ url: '/user/order/historyOrders', data }),
  getOrderDetail: (id) => request({ url: `/user/order/orderDetail/${id}` }),
  cancelOrder: (id) => request({ url: `/user/order/cancel/${id}`, method: 'PUT' }),
  reminderOrder: (id) => request({ url: `/user/order/reminder/${id}` }),
  repetitionOrder: (id) => request({ url: `/user/order/repetition/${id}`, method: 'POST' }),
  payOrder: (data) => request({ url: '/user/order/payment', method: 'PUT', data })
};
