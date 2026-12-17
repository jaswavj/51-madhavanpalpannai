package com.billing.employee;

import com.billing.common.JdbcPageHelper;
import com.billing.core.pagination.PageResult;
import com.billing.employee.dto.EmployeeAdvanceRequest;
import com.billing.employee.dto.EmployeeSalaryPayRequest;
import com.billing.employee.dto.EmployeeSaveRequest;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class EmployeeService {

    private final JdbcTemplate jdbcTemplate;

    @PostConstruct
    public void ensureTables() {
        try {
            jdbcTemplate.execute(
                    "CREATE TABLE IF NOT EXISTS employee ("
                            + "id BIGINT NOT NULL AUTO_INCREMENT, "
                            + "name VARCHAR(120) NOT NULL, "
                            + "phone VARCHAR(32) NULL, "
                            + "address VARCHAR(255) NULL, "
                            + "salary DOUBLE NOT NULL DEFAULT 0, "
                            + "salary_type VARCHAR(16) NOT NULL DEFAULT 'monthly', "
                            + "joining_date DATE NULL, "
                            + "is_active INT NOT NULL DEFAULT 1, "
                            + "uid BIGINT NULL, "
                            + "branch_id INT NULL, "
                            + "created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, "
                            + "PRIMARY KEY (id)"
                            + ")"
            );
            jdbcTemplate.execute(
                    "CREATE TABLE IF NOT EXISTS employee_salary_txn ("
                            + "id BIGINT NOT NULL AUTO_INCREMENT, "
                            + "employee_id BIGINT NOT NULL, "
                            + "txn_type VARCHAR(16) NOT NULL, "
                            + "amount DOUBLE NOT NULL DEFAULT 0, "
                            + "advance_used DOUBLE NOT NULL DEFAULT 0, "
                            + "leave_deduction DOUBLE NOT NULL DEFAULT 0, "
                            + "notes VARCHAR(255) NULL, "
                            + "txn_date DATE NOT NULL, "
                            + "period_from DATE NULL, "
                            + "period_to DATE NULL, "
                            + "uid BIGINT NULL, "
                            + "is_active INT NOT NULL DEFAULT 1, "
                            + "branch_id INT NULL, "
                            + "created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, "
                            + "PRIMARY KEY (id), "
                            + "KEY idx_emp_sal_emp (employee_id), "
                            + "KEY idx_emp_sal_date (txn_date)"
                            + ")"
            );
            try {
                jdbcTemplate.execute(
                        "ALTER TABLE employee_salary_txn ADD COLUMN leave_deduction DOUBLE NOT NULL DEFAULT 0"
                );
            } catch (Exception ignoredCol) {
                // column already exists on upgraded shops
            }
        } catch (Exception ignored) {
            // shops without CREATE still start; salary screens show empty until tables exist
        }
    }

    public List<Map<String, Object>> list(String q) {
        ensureTables();
        String sql = "SELECT id, name, phone, address, salary, salary_type, joining_date, is_active "
                + "FROM employee WHERE is_active = 1 ";
        List<Object> args = new ArrayList<>();
        String term = q == null ? "" : q.trim();
        if (!term.isEmpty()) {
            sql += "AND (name LIKE ? OR IFNULL(phone,'') LIKE ?) ";
            String like = "%" + term + "%";
            args.add(like);
            args.add(like);
        }
        sql += "ORDER BY name";
        return jdbcTemplate.query(sql, (rs, i) -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", rs.getLong("id"));
            row.put("name", nz(rs.getString("name")));
            row.put("phone", nz(rs.getString("phone")));
            row.put("address", nz(rs.getString("address")));
            row.put("salary", rs.getDouble("salary"));
            row.put("salaryType", nz(rs.getString("salary_type")));
            row.put("joiningDate", asStr(rs.getObject("joining_date")));
            row.put("isActive", rs.getInt("is_active"));
            return row;
        }, args.toArray());
    }

    @Transactional
    public boolean save(EmployeeSaveRequest request, Long uid) {
        ensureTables();
        if (request == null) {
            throw new RuntimeException("Employee details are required");
        }
        String name = required(request.getName(), "Employee name is required");
        String phone = request.getPhone() == null ? "" : request.getPhone().trim();
        String address = request.getAddress() == null ? "" : request.getAddress().trim();
        double salary = nz(request.getSalary());
        if (salary < 0) {
            throw new RuntimeException("Salary cannot be negative");
        }
        String type = normalizeType(request.getSalaryType());
        String joining = required(request.getJoiningDate(), "Joining date is required");
        Long id = request.getId();
        if (id != null && id > 0) {
            int updated = jdbcTemplate.update(
                    "UPDATE employee SET name=?, phone=?, address=?, salary=?, salary_type=?, joining_date=? WHERE id=? AND is_active=1",
                    name, phone, address, salary, type, joining, id
            );
            if (updated == 0) {
                throw new RuntimeException("Employee not found");
            }
            return true;
        }
        jdbcTemplate.update(
                "INSERT INTO employee (name, phone, address, salary, salary_type, joining_date, is_active, uid) VALUES (?,?,?,?,?,?,1,?)",
                name, phone, address, salary, type, joining, uid
        );
        return true;
    }

    @Transactional
    public boolean block(Long id) {
        ensureTables();
        if (id == null || id <= 0) {
            throw new RuntimeException("Employee not found");
        }
        int updated = jdbcTemplate.update("UPDATE employee SET is_active = 0 WHERE id = ?", id);
        if (updated == 0) {
            throw new RuntimeException("Employee not found");
        }
        return true;
    }

    public Map<String, Object> salaryList(String from, String to, String salaryType) {
        ensureTables();
        LocalDate fromD = LocalDate.parse(required(from, "From date is required"));
        LocalDate toD = LocalDate.parse(required(to, "To date is required"));
        if (toD.isBefore(fromD)) {
            throw new RuntimeException("To date cannot be before from date");
        }
        String wantType = salaryType == null ? "" : salaryType.trim().toLowerCase();
        List<Map<String, Object>> employees = list(null);
        List<Map<String, Object>> rows = new ArrayList<>();
        double sumSalary = 0;
        double sumLeave = 0;
        double sumAdvance = 0;
        double sumPaid = 0;
        double sumOutstanding = 0;
        double sumPayable = 0;
        for (Map<String, Object> emp : employees) {
            String type = String.valueOf(emp.get("salaryType"));
            if (!wantType.isEmpty() && !wantType.equalsIgnoreCase(type)) {
                continue;
            }
            long id = ((Number) emp.get("id")).longValue();
            double salary = ((Number) emp.get("salary")).doubleValue();
            LocalDate joining = parseDate(String.valueOf(emp.get("joiningDate")));
            if (joining != null && joining.isAfter(toD)) {
                continue;
            }
            double advances = sumTxn(id, "ADVANCE", fromD, toD, false);
            double paid = sumPayPeriod(id, fromD, toD, false);
            double recovered = sumPayPeriod(id, fromD, toD, true);
            double leave = sumLeavePeriod(id, fromD, toD);
            double outstanding = Math.max(0, sumTxn(id, "ADVANCE", null, null, false) - sumTxn(id, "PAY", null, null, true));
            double payable = Math.max(0, salary - leave - paid - recovered);
            Map<String, Object> row = new LinkedHashMap<>(emp);
            row.put("leaveDeduction", r2(leave));
            row.put("notes", periodNotes(id, fromD, toD));
            row.put("advances", r2(advances));
            row.put("paid", r2(paid));
            row.put("recovered", r2(recovered));
            row.put("outstandingAdvance", r2(outstanding));
            row.put("payable", r2(payable));
            rows.add(row);
            sumSalary += salary;
            sumLeave += leave;
            sumAdvance += advances;
            sumPaid += paid;
            sumOutstanding += outstanding;
            sumPayable += payable;
        }
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("employees", rows.size());
        summary.put("salary", r2(sumSalary));
        summary.put("leaveDeduction", r2(sumLeave));
        summary.put("advances", r2(sumAdvance));
        summary.put("paid", r2(sumPaid));
        summary.put("outstandingAdvance", r2(sumOutstanding));
        summary.put("payable", r2(sumPayable));
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("items", rows);
        data.put("summary", summary);
        return data;
    }

    public Map<String, Object> salaryReport(String from, String to, String q, int page, int size) {
        ensureTables();
        LocalDate fromD = LocalDate.parse(required(from, "From date is required"));
        LocalDate toD = LocalDate.parse(required(to, "To date is required"));
        if (toD.isBefore(fromD)) {
            throw new RuntimeException("To date cannot be before from date");
        }
        String sql = "SELECT t.id, e.name, IFNULL(e.phone,'') AS phone, t.txn_type, t.amount, t.advance_used, "
                + "IFNULL(t.leave_deduction,0) AS leave_deduction, IFNULL(t.notes,'') AS notes, t.txn_date, "
                + "t.period_from, t.period_to, IFNULL(u.user_name,'') AS user_name "
                + "FROM employee_salary_txn t "
                + "JOIN employee e ON e.id = t.employee_id "
                + "LEFT JOIN users u ON u.id = t.uid "
                + "WHERE t.is_active = 1 AND t.txn_date BETWEEN ? AND ? ";
        List<Object> args = new ArrayList<>();
        args.add(fromD.toString());
        args.add(toD.toString());
        String term = q == null ? "" : q.trim();
        if (!term.isEmpty()) {
            sql += "AND (e.name LIKE ? OR IFNULL(e.phone,'') LIKE ?) ";
            String like = "%" + term + "%";
            args.add(like);
            args.add(like);
        }
        sql += "ORDER BY t.txn_date DESC, t.id DESC";
        List<Map<String, Object>> all = jdbcTemplate.query(sql, (rs, i) -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", rs.getLong("id"));
            row.put("employeeName", nz(rs.getString("name")));
            row.put("phone", nz(rs.getString("phone")));
            row.put("type", nz(rs.getString("txn_type")));
            row.put("amount", rs.getDouble("amount"));
            row.put("advanceUsed", rs.getDouble("advance_used"));
            row.put("leaveDeduction", rs.getDouble("leave_deduction"));
            row.put("notes", nz(rs.getString("notes")));
            row.put("date", asStr(rs.getObject("txn_date")));
            row.put("periodFrom", asStr(rs.getObject("period_from")));
            row.put("periodTo", asStr(rs.getObject("period_to")));
            row.put("userName", nz(rs.getString("user_name")));
            return row;
        }, args.toArray());
        double paid = 0;
        double advances = 0;
        double leave = 0;
        double recovered = 0;
        for (Map<String, Object> row : all) {
            String type = String.valueOf(row.get("type"));
            double amount = ((Number) row.get("amount")).doubleValue();
            if ("ADVANCE".equalsIgnoreCase(type)) {
                advances += amount;
            } else {
                paid += amount;
                leave += ((Number) row.get("leaveDeduction")).doubleValue();
                recovered += ((Number) row.get("advanceUsed")).doubleValue();
            }
        }
        PageResult<Map<String, Object>> pg = JdbcPageHelper.slice(all, page, size);
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("entries", all.size());
        summary.put("paid", r2(paid));
        summary.put("advances", r2(advances));
        summary.put("leaveDeduction", r2(leave));
        summary.put("advanceUsed", r2(recovered));
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("items", pg.getItems());
        data.put("total", pg.getTotal());
        data.put("page", pg.getPage());
        data.put("size", pg.getSize());
        data.put("summary", summary);
        return data;
    }

    public List<Map<String, Object>> ledger(Long employeeId) {
        ensureTables();
        requireEmployee(employeeId);
        return jdbcTemplate.query(
                "SELECT t.id, t.txn_type, t.amount, t.advance_used, IFNULL(t.leave_deduction,0) AS leave_deduction, t.notes, t.txn_date, t.period_from, t.period_to, "
                        + "IFNULL(u.user_name,'') AS user_name "
                        + "FROM employee_salary_txn t LEFT JOIN users u ON u.id = t.uid "
                        + "WHERE t.employee_id = ? AND t.is_active = 1 ORDER BY t.txn_date DESC, t.id DESC",
                (rs, i) -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("id", rs.getLong("id"));
                    row.put("type", nz(rs.getString("txn_type")));
                    row.put("amount", rs.getDouble("amount"));
                    row.put("advanceUsed", rs.getDouble("advance_used"));
                    row.put("leaveDeduction", rs.getDouble("leave_deduction"));
                    row.put("notes", nz(rs.getString("notes")));
                    row.put("date", asStr(rs.getObject("txn_date")));
                    row.put("periodFrom", asStr(rs.getObject("period_from")));
                    row.put("periodTo", asStr(rs.getObject("period_to")));
                    row.put("userName", nz(rs.getString("user_name")));
                    return row;
                },
                employeeId
        );
    }

    @Transactional
    public boolean giveAdvance(EmployeeAdvanceRequest request, Long uid) {
        ensureTables();
        if (request == null) {
            throw new RuntimeException("Advance details are required");
        }
        long empId = requireEmployee(request.getEmployeeId());
        double amount = nz(request.getAmount());
        if (amount <= 0) {
            throw new RuntimeException("Enter a valid advance amount");
        }
        String date = required(request.getDate(), "Date is required");
        String notes = request.getNotes() == null ? "" : request.getNotes().trim();
        jdbcTemplate.update(
                "INSERT INTO employee_salary_txn (employee_id, txn_type, amount, advance_used, notes, txn_date, uid, is_active) "
                        + "VALUES (?, 'ADVANCE', ?, 0, ?, ?, ?, 1)",
                empId, amount, notes, date, uid
        );
        return true;
    }

    @Transactional
    public boolean paySalary(EmployeeSalaryPayRequest request, Long uid) {
        ensureTables();
        if (request == null) {
            throw new RuntimeException("Payment details are required");
        }
        long empId = requireEmployee(request.getEmployeeId());
        LocalDate fromD = LocalDate.parse(required(request.getPeriodFrom(), "Period from is required"));
        LocalDate toD = LocalDate.parse(required(request.getPeriodTo(), "Period to is required"));
        Map<String, Object> emp = employeeById(empId);
        double salary = ((Number) emp.get("salary")).doubleValue();
        LocalDate joining = parseDate(String.valueOf(emp.get("joiningDate")));
        if (joining != null && joining.isAfter(toD)) {
            throw new RuntimeException("Employee had not joined in this period");
        }
        double paid = sumPayPeriod(empId, fromD, toD, false);
        double recovered = sumPayPeriod(empId, fromD, toD, true);
        double prevLeave = sumLeavePeriod(empId, fromD, toD);
        double remaining = Math.max(0, salary - prevLeave - paid - recovered);
        if (remaining <= 0.009) {
            throw new RuntimeException("Salary for this period is already settled");
        }
        double leave = nz(request.getLeaveDeduction());
        if (leave < 0) {
            throw new RuntimeException("Leave deduction cannot be negative");
        }
        if (leave - remaining > 0.05) {
            throw new RuntimeException("Leave deduction cannot be more than remaining salary");
        }
        boolean useAdvance = request.getUseAdvance() == null || request.getUseAdvance();
        double outstanding = Math.max(0, sumTxn(empId, "ADVANCE", null, null, false) - sumTxn(empId, "PAY", null, null, true));
        double cash = nz(request.getAmount());
        if (cash < 0) {
            throw new RuntimeException("Paid amount cannot be negative");
        }
        double due = Math.max(0, remaining - leave);
        double advanceUsed = 0;
        if (useAdvance) {
            advanceUsed = Math.min(outstanding, Math.max(0, due - cash));
        }
        if (cash + advanceUsed + leave <= 0.009) {
            throw new RuntimeException("Enter cash, leave deduction or deduct advance");
        }
        if (cash + advanceUsed - due > 0.05) {
            throw new RuntimeException("Payment cannot be more than remaining salary");
        }
        String date = required(request.getDate(), "Date is required");
        String notes = request.getNotes() == null ? "" : request.getNotes().trim();
        jdbcTemplate.update(
                "INSERT INTO employee_salary_txn (employee_id, txn_type, amount, advance_used, leave_deduction, notes, txn_date, period_from, period_to, uid, is_active) "
                        + "VALUES (?, 'PAY', ?, ?, ?, ?, ?, ?, ?, ?, 1)",
                empId, cash, advanceUsed, leave, notes, date, fromD.toString(), toD.toString(), uid
        );
        return true;
    }

    private double sumLeavePeriod(long employeeId, LocalDate from, LocalDate to) {
        Double value = jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(leave_deduction), 0) FROM employee_salary_txn "
                        + "WHERE employee_id = ? AND txn_type = 'PAY' AND is_active = 1 AND period_from = ? AND period_to = ?",
                Double.class,
                employeeId, from.toString(), to.toString()
        );
        return value == null ? 0 : value;
    }

    private String periodNotes(long employeeId, LocalDate from, LocalDate to) {
        List<String> notes = jdbcTemplate.query(
                "SELECT notes FROM employee_salary_txn WHERE employee_id = ? AND is_active = 1 "
                        + "AND ((txn_type = 'PAY' AND period_from = ? AND period_to = ?) OR (txn_type = 'ADVANCE' AND txn_date BETWEEN ? AND ?)) "
                        + "AND IFNULL(notes,'') <> '' ORDER BY id DESC",
                (rs, i) -> nz(rs.getString("notes")),
                employeeId, from.toString(), to.toString(), from.toString(), to.toString()
        );
        return notes.isEmpty() ? "" : notes.get(0);
    }

    private double sumPayPeriod(long employeeId, LocalDate from, LocalDate to, boolean advanceUsed) {
        String col = advanceUsed ? "advance_used" : "amount";
        Double value = jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(" + col + "), 0) FROM employee_salary_txn "
                        + "WHERE employee_id = ? AND txn_type = 'PAY' AND is_active = 1 AND period_from = ? AND period_to = ?",
                Double.class,
                employeeId, from.toString(), to.toString()
        );
        return value == null ? 0 : value;
    }

    private double sumTxn(long employeeId, String type, LocalDate from, LocalDate to, boolean advanceUsed) {
        String col = advanceUsed ? "advance_used" : "amount";
        String sql = "SELECT COALESCE(SUM(" + col + "), 0) FROM employee_salary_txn "
                + "WHERE employee_id = ? AND txn_type = ? AND is_active = 1 ";
        List<Object> args = new ArrayList<>();
        args.add(employeeId);
        args.add(type);
        if (from != null && to != null) {
            sql += "AND txn_date BETWEEN ? AND ? ";
            args.add(from.toString());
            args.add(to.toString());
        }
        Double value = jdbcTemplate.queryForObject(sql, Double.class, args.toArray());
        return value == null ? 0 : value;
    }

    private Map<String, Object> employeeById(long id) {
        List<Map<String, Object>> rows = jdbcTemplate.query(
                "SELECT id, name, phone, address, salary, salary_type, joining_date FROM employee WHERE id = ? AND is_active = 1",
                (rs, i) -> {
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("id", rs.getLong("id"));
                    row.put("name", nz(rs.getString("name")));
                    row.put("phone", nz(rs.getString("phone")));
                    row.put("address", nz(rs.getString("address")));
                    row.put("salary", rs.getDouble("salary"));
                    row.put("salaryType", nz(rs.getString("salary_type")));
                    row.put("joiningDate", asStr(rs.getObject("joining_date")));
                    return row;
                },
                id
        );
        if (rows.isEmpty()) {
            throw new RuntimeException("Employee not found");
        }
        return rows.get(0);
    }

    private long requireEmployee(Long id) {
        if (id == null || id <= 0) {
            throw new RuntimeException("Select an employee");
        }
        employeeById(id);
        return id;
    }

    private String normalizeType(String type) {
        String value = type == null ? "" : type.trim().toLowerCase();
        if (value.equals("daily") || value.equals("weekly") || value.equals("monthly")) {
            return value;
        }
        throw new RuntimeException("Select salary type: daily, weekly or monthly");
    }

    private String required(String value, String message) {
        if (value == null || value.trim().isEmpty()) {
            throw new RuntimeException(message);
        }
        return value.trim();
    }

    private LocalDate parseDate(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(value.length() > 10 ? value.substring(0, 10) : value);
        } catch (Exception ignored) {
            return null;
        }
    }

    private String nz(String value) {
        return value == null ? "" : value;
    }

    private String asStr(Object value) {
        return value == null ? "" : value.toString();
    }

    private double nz(Double value) {
        return value == null ? 0 : value;
    }

    private double r2(double v) {
        return Math.round(v * 100.0) / 100.0;
    }
}
