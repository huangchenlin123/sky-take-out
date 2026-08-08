package com.sky.controller.user;

import com.sky.result.Result;
import io.swagger.annotations.Api;
import io.swagger.annotations.ApiOperation;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;

/**
 * C端-购物车接口（占位）
 * 说明：购物车功能暂未实现，此控制器仅避免前端请求 /user/shoppingCart/list 时返回 404。
 *       后续实现购物车功能时，将这里的空实现替换为真实逻辑即可。
 */
@RestController("userShoppingCartController")
@RequestMapping("/user/shoppingCart")
@Api(tags = "C端-购物车接口")
public class ShoppingCartController {

    /**
     * 查看购物车
     * @return 暂返回空列表
     */
    @GetMapping("/list")
    @ApiOperation("查看购物车")
    public Result<List<Object>> list() {
        return Result.success(new ArrayList<>());
    }
}
