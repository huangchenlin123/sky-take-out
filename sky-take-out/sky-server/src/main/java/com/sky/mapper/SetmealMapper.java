package com.sky.mapper;

import com.github.pagehelper.Page;
import com.sky.dto.SetmealPageQueryDTO;
import com.sky.entity.Setmeal;
import com.sky.entity.SetmealDish;
import com.sky.vo.SetmealVO;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface SetmealMapper {


    @Select("select * from setmeal where id = #{id}")
     Setmeal getById(Long id) ;

    void insert(Setmeal setmeal) ;

    /**
     * 根据分类id查询套餐的数量
     * @param id
     * @return
     */
    @Select("select * from setmeal where category_id = #{categoryId}")
    Integer countByCategoryId(Long id);

    void insertBatch(@Param("list") List<SetmealDish> setmealDishes);

    Page<SetmealVO> page(SetmealPageQueryDTO setmealDTO);

    void deleteBatch(List<Long> ids);

    void update(Setmeal updateSetmeal);
}
