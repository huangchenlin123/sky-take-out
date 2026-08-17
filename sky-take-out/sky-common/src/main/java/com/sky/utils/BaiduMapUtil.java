package com.sky.utils;

import com.alibaba.fastjson.JSONObject;
import lombok.extern.slf4j.Slf4j;
import org.apache.http.client.config.RequestConfig;
import org.apache.http.client.methods.CloseableHttpResponse;
import org.apache.http.client.methods.HttpGet;
import org.apache.http.impl.client.CloseableHttpClient;
import org.apache.http.impl.client.HttpClients;
import org.apache.http.util.EntityUtils;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@Component
@Slf4j
public class BaiduMapUtil {
    // 百度地图 AK，从配置文件 sky.baidu.ak 读取
    @Value("${sky.baidu.ak}")
    private String ak;

    // 地理编码API地址（服务端AK需用 geocoding/v3，旧 geocoder/v2 仅兼容浏览器端AK）
    private static final String GEOCODE_URL = "https://api.map.baidu.com/geocoding/v3/";
    // 路线规划API地址（驾车）
    private static final String DIRECTION_URL = "https://api.map.baidu.com/direction/v2/driving";

    /**
     * 1. 地址解析：将地址转为经纬度坐标
     * @param address 详细地址
     * @return 经纬度字符串 "lat,lng"，解析失败返回 null
     */
    public String getCoordinate(String address) {
        // 中文地址需进行 URL 编码，否则请求失败或解析错误
        String encodedAddress = URLEncoder.encode(address, StandardCharsets.UTF_8);
        String url = GEOCODE_URL + "?address=" + encodedAddress + "&output=json&ak=" + ak;
        String result = doGet(url);
        if (result != null) {
            JSONObject json = JSONObject.parseObject(result);
            if (json.getInteger("status") == 0) {
                JSONObject location = json.getJSONObject("result").getJSONObject("location");
                return location.getString("lat") + "," + location.getString("lng");
            }
            log.warn("地址解析失败, status={}, message={}", json.getInteger("status"), json.getString("message"));
        }
        return null;
    }

    /**
     * 2. 计算驾车距离（米）
     * @param origin 起点经纬度 "lat,lng"
     * @param destination 终点经纬度 "lat,lng"
     * @return 距离（米），失败返回 null
     */
    public Long calculateDrivingDistance(String origin, String destination) {
        String url = DIRECTION_URL + "?origin=" + origin + "&destination=" + destination + "&ak=" + ak;
        String result = doGet(url);
        if (result != null) {
            JSONObject json = JSONObject.parseObject(result);
            if (json.getInteger("status") == 0) {
                JSONObject resultJson = json.getJSONObject("result");
                // 兼容 routes 为空数组的情况，避免越界异常
                if (resultJson != null && resultJson.getJSONArray("routes") != null
                        && !resultJson.getJSONArray("routes").isEmpty()) {
                    // 解析 routes 数组下的 distance 字段（单位：米）
                    JSONObject route = resultJson.getJSONArray("routes").getJSONObject(0);
                    return route.getLong("distance");
                }
            }
            log.warn("距离计算失败, status={}, message={}", json.getInteger("status"), json.getString("message"));
        }
        return null;
    }

    // 封装HttpGet请求：发送GET请求并返回响应字符串，异常返回 null
    private String doGet(String url) {
        CloseableHttpClient httpClient = HttpClients.createDefault();
        try {
            HttpGet request = new HttpGet(url);
            RequestConfig config = RequestConfig.custom()
                    .setConnectTimeout(3000)
                    .setSocketTimeout(5000)
                    .build();
            request.setConfig(config);
            try (CloseableHttpResponse response = httpClient.execute(request)) {
                return EntityUtils.toString(response.getEntity(), StandardCharsets.UTF_8.name());
            }
        } catch (IOException e) {
            log.error("百度地图API请求失败: {}", url, e);
            return null;
        } finally {
            try {
                httpClient.close();
            } catch (IOException e) {
                log.error("关闭httpClient失败", e);
            }
        }
    }
}
