const api = require('../../api/index');

Page({
  data: {
    list: []
  },

  onShow() {
    this.loadList();
  },

  loadList() {
    api.getAddressList()
      .then((res) => this.setData({ list: res.data || [] }))
      .catch(() => this.setData({ list: [] }));
  },

  addAddress() {
    wx.navigateTo({ url: '/pages/addressEdit/addressEdit' });
  },

  editAddress(e) {
    const id = e.currentTarget.dataset.id;
    wx.navigateTo({ url: `/pages/addressEdit/addressEdit?id=${id}` });
  },

  setDefault(e) {
    const item = e.currentTarget.dataset.item;
    api.setDefaultAddress({ id: item.id })
      .then(() => this.loadList())
      .catch(() => {});
  },

  deleteAddress(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '提示',
      content: '确定删除该地址吗？',
      success: (res) => {
        if (res.confirm) {
          api.deleteAddress(id).then(() => this.loadList()).catch(() => {});
        }
      }
    });
  }
});
