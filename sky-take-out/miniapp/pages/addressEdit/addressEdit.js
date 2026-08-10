const api = require('../../api/index');

Page({
  data: {
    id: null,
    form: {
      consignee: '',
      phone: '',
      provinceName: '',
      cityName: '',
      districtName: '',
      detail: '',
      label: '',
      isDefault: 0
    }
  },

  onLoad(options) {
    if (options.id) {
      this.setData({ id: options.id });
      wx.setNavigationBarTitle({ title: '编辑地址' });
      this.loadAddress(options.id);
    } else {
      wx.setNavigationBarTitle({ title: '新增地址' });
    }
  },

  loadAddress(id) {
    api.getAddressById(id).then((res) => {
      const item = res.data;
      if (item) {
        this.setData({
          form: {
            consignee: item.consignee || '',
            phone: item.phone || '',
            provinceName: item.provinceName || '',
            cityName: item.cityName || '',
            districtName: item.districtName || '',
            detail: item.detail || '',
            label: item.label || '',
            isDefault: item.isDefault || 0
          }
        });
      }
    }).catch(() => {
      wx.showToast({ title: '加载地址失败', icon: 'none' });
      setTimeout(() => wx.navigateBack(), 1500);
    });
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field;
    this.setData({ [`form.${field}`]: e.detail.value });
  },

  onRegionChange(e) {
    const [provinceName, cityName, districtName] = e.detail.value;
    this.setData({ 'form.provinceName': provinceName, 'form.cityName': cityName, 'form.districtName': districtName });
  },

  onDefaultChange(e) {
    this.setData({ 'form.isDefault': e.detail.value ? 1 : 0 });
  },

  save() {
    const f = this.data.form;
    if (!f.consignee) return wx.showToast({ title: '请填写收货人', icon: 'none' });
    if (!f.phone || !/^1\d{10}$/.test(f.phone)) return wx.showToast({ title: '请填写正确的手机号', icon: 'none' });
    if (!f.provinceName) return wx.showToast({ title: '请选择所在地区', icon: 'none' });
    if (!f.detail) return wx.showToast({ title: '请填写详细地址', icon: 'none' });

    const payload = { ...f };
    if (this.data.id) {
      payload.id = this.data.id;
      api.editAddress(payload)
        .then(() => { wx.showToast({ title: '保存成功', icon: 'success' }); setTimeout(() => wx.navigateBack(), 500); })
        .catch(() => {});
    } else {
      api.addAddress(payload)
        .then(() => { wx.showToast({ title: '保存成功', icon: 'success' }); setTimeout(() => wx.navigateBack(), 500); })
        .catch(() => {});
    }
  }
});
