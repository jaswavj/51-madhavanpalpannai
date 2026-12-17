package com.billing.employee;

import com.billing.common.JdbcPageHelper;
import com.billing.core.response.ResponseDO;
import com.billing.employee.dto.EmployeeAdvanceRequest;
import com.billing.employee.dto.EmployeeSalaryPayRequest;
import com.billing.employee.dto.EmployeeSaveRequest;
import com.billing.security.PlatformSecurityContext;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/employees")
public class EmployeeController {

    private final EmployeeService employeeService;
    private final PlatformSecurityContext securityContext;

    @GetMapping
    public ResponseDO list(@RequestParam(required = false) String q,
                           @RequestParam(defaultValue = "0") int page,
                           @RequestParam(defaultValue = "25") int size) {
        return ok(JdbcPageHelper.slice(employeeService.list(q), page, size));
    }

    @PostMapping
    public ResponseDO save(@RequestBody EmployeeSaveRequest request) {
        return ok(employeeService.save(request, currentUserId()));
    }

    @PostMapping("/{id}/block")
    public ResponseDO block(@PathVariable Long id) {
        return ok(employeeService.block(id));
    }

    @GetMapping("/salary")
    public ResponseDO salaryList(@RequestParam String from,
                                 @RequestParam String to,
                                 @RequestParam(required = false) String type) {
        return ok(employeeService.salaryList(from, to, type));
    }

    @GetMapping("/salary/report")
    public ResponseDO salaryReport(@RequestParam String from,
                                   @RequestParam String to,
                                   @RequestParam(required = false) String q,
                                   @RequestParam(defaultValue = "0") int page,
                                   @RequestParam(defaultValue = "25") int size) {
        return ok(employeeService.salaryReport(from, to, q, page, size));
    }

    @GetMapping("/{id}/ledger")
    public ResponseDO ledger(@PathVariable Long id) {
        return ok(employeeService.ledger(id));
    }

    @PostMapping("/advance")
    public ResponseDO advance(@RequestBody EmployeeAdvanceRequest request) {
        return ok(employeeService.giveAdvance(request, currentUserId()));
    }

    @PostMapping("/pay")
    public ResponseDO pay(@RequestBody EmployeeSalaryPayRequest request) {
        return ok(employeeService.paySalary(request, currentUserId()));
    }

    private Long currentUserId() {
        return securityContext.authenticateUser().getId();
    }

    private ResponseDO ok(Object data) {
        ResponseDO response = new ResponseDO();
        response.setSuccess(true);
        response.setData(data);
        return response;
    }
}
