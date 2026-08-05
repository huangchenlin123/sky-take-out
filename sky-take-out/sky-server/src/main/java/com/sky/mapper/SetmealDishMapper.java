package com.sky.mapper;

import com.sky.entity.SetmealDish;
import org.apache.ibatis.annotations.Mapper;

import java.util.List;

@Mapper
public interface SetmealDishMapper {

    void insertBatch(List<SetmealDish> list);
    List<Long> getSetmealIdsByDishIds(List<Long> dishIds);

    Integer countSetmealByDishIdAndStatus(Long id, Integer status);

    void deleteBySetmealId(Long id);
}
