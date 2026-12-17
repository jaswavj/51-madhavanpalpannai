package com.billing.employee.dto;

import lombok.Data;

@Data
public class EmployeeAdvanceRequest {
    private Long employeeId;
    private Double amount;
    private String date;
    private String notes;
}
