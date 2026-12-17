package com.billing.employee.dto;

import lombok.Data;

@Data
public class EmployeeSaveRequest {
    private Long id;
    private String name;
    private String phone;
    private String address;
    private Double salary;
    private String salaryType;
    private String joiningDate;
}
