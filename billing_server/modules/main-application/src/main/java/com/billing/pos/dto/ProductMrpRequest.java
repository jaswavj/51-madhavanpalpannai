package com.billing.pos.dto;

import lombok.Data;

@Data
public class ProductMrpRequest {
    private Double mrp;
    private Long batchId;
}
