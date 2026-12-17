package com.billing.employee.dto;

import lombok.Data;

@Data
public class EmployeeSalaryPayRequest {
    private Long employeeId;
    private Double amount;
    private Double leaveDeduction;
    private Boolean useAdvance;
    private String date;
    private String notes;
    private String periodFrom;
    private String periodTo;
}
