package com.billing.credit.dto;

import lombok.Data;

import java.util.List;

@Data
public class CustomerMonthDetailData {
    private Long customerId;
    private String name;
    private String phone;
    private String shopName;
    private String shopAddress;
    private Integer year;
    private Integer month;
    private String monthLabel;
    private List<CustomerMonthLine> rows;
    private Double monthQty;
    private Double monthTotal;
    private Double oldBalance;
    private Double monthBalance;
    private Double totalBalance;
}
