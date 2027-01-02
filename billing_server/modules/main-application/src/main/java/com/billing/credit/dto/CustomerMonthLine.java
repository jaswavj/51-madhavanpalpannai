package com.billing.credit.dto;

import lombok.Data;

@Data
public class CustomerMonthLine {
    private String date;
    private String collectTime;
    private Double qty;
    private Double rate;
    private Double total;
    private String billNo;
}
