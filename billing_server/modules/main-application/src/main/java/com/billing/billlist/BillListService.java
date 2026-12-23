package com.billing.billlist;

import com.billing.common.JdbcPageHelper;
import com.billing.core.pagination.PageResult;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class BillListService {

    private final JdbcTemplate jdbcTemplate;

    public Map<String, Object> sales(String from, String to, String q, String collectTime, int page, int size) {
        String fromDate = required(from, "From date is required");
        String toDate = required(to, "To date is required");
        String term = q == null ? "" : q.trim();
        String sql = "SELECT a.id, a.bill_display, IFNULL(a.cusName, '') AS party_name, a.date, a.time, "
                + "COALESCE((SELECT SUM(d.qty) FROM prod_bill_details d WHERE d.bill_id = a.id), 0) AS qty, "
                + "a.total AS amount, a.payable AS total, IFNULL(a.milk_collect_time,'') AS collect_time "
                + "FROM prod_bill a "
                + "WHERE IFNULL(a.is_cancelled, 0) = 0 AND a.date BETWEEN ? AND ? ";
        List<Object> args = new ArrayList<>();
        args.add(fromDate);
        args.add(toDate);
        if (!term.isEmpty()) {
            sql += "AND (IFNULL(a.cusName, '') LIKE ? OR IFNULL(a.bill_display, '') LIKE ?) ";
            String like = "%" + term + "%";
            args.add(like);
            args.add(like);
        }
        String slot = collectTime == null ? "" : collectTime.trim().toLowerCase();
        if (slot.equals("morning") || slot.equals("evening")) {
            sql += "AND IFNULL(a.milk_collect_time,'morning') = ? ";
            args.add(slot);
        }
        sql += "ORDER BY a.date DESC, a.time DESC, a.id DESC";
        return paged(sql, args, page, size, (rs, i) -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", rs.getLong("id"));
            row.put("billNo", nz(rs.getString("bill_display")));
            row.put("partyName", nz(rs.getString("party_name")));
            row.put("date", asStr(rs.getObject("date")));
            row.put("time", asStr(rs.getObject("time")));
            row.put("qty", rs.getDouble("qty"));
            row.put("amount", rs.getDouble("amount"));
            row.put("total", rs.getDouble("total"));
            String collect = nz(rs.getString("collect_time"));
            row.put("collectTime", "evening".equalsIgnoreCase(collect) ? "Evening" : "Morning");
            return row;
        });
    }

    public Map<String, Object> purchases(String from, String to, String q, String collectTime, int page, int size) {
        String fromDate = required(from, "From date is required");
        String toDate = required(to, "To date is required");
        String term = q == null ? "" : q.trim();
        String sql = "SELECT a.id, a.invno, a.prno, IFNULL(c.name, '') AS party_name, a.ent_date, a.invdate, "
                + "COALESCE((SELECT SUM(pd.quantity) FROM prod_purchase_details pd WHERE pd.prid = a.id), 0) AS qty, "
                + "COALESCE((SELECT SUM(pd.totalamt) FROM prod_purchase_details pd WHERE pd.prid = a.id), 0) AS amount, "
                + "a.total AS total, IFNULL(a.milk_collect_time,'') AS collect_time "
                + "FROM prod_purchase a JOIN prod_supplier c ON c.id = a.deal_id "
                + "WHERE IFNULL(a.is_cancelled, 0) = 0 AND a.invno != '' AND a.ent_date BETWEEN ? AND ? ";
        List<Object> args = new ArrayList<>();
        args.add(fromDate);
        args.add(toDate);
        if (!term.isEmpty()) {
            sql += "AND (IFNULL(c.name, '') LIKE ? OR IFNULL(a.invno, '') LIKE ? OR IFNULL(a.prno, '') LIKE ?) ";
            String like = "%" + term + "%";
            args.add(like);
            args.add(like);
            args.add(like);
        }
        String slot = collectTime == null ? "" : collectTime.trim().toLowerCase();
        if (slot.equals("morning") || slot.equals("evening")) {
            sql += "AND IFNULL(a.milk_collect_time,'morning') = ? ";
            args.add(slot);
        }
        sql += "ORDER BY a.ent_date DESC, a.id DESC";
        return paged(sql, args, page, size, (rs, i) -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", rs.getLong("id"));
            row.put("billNo", nz(rs.getString("invno")));
            row.put("prno", nz(rs.getString("prno")));
            row.put("partyName", nz(rs.getString("party_name")));
            row.put("date", asStr(rs.getObject("ent_date")));
            row.put("invoiceDate", asStr(rs.getObject("invdate")));
            row.put("qty", rs.getDouble("qty"));
            row.put("amount", rs.getDouble("amount"));
            row.put("total", rs.getDouble("total"));
            String collect = nz(rs.getString("collect_time"));
            row.put("collectTime", "evening".equalsIgnoreCase(collect) ? "Evening" : "Morning");
            return row;
        });
    }

    private Map<String, Object> paged(String sql, List<Object> args, int page, int size,
                                      RowMapper<Map<String, Object>> mapper) {
        PageResult<Map<String, Object>> pg = JdbcPageHelper.query(jdbcTemplate, sql, mapper, page, size, args.toArray());
        int orderAt = sql.toUpperCase().lastIndexOf(" ORDER BY ");
        String sumFrom = orderAt > 0 ? sql.substring(0, orderAt) : sql;
        String sumSql = "SELECT COUNT(*) AS bills, COALESCE(SUM(qty), 0) AS qty, "
                + "COALESCE(SUM(amount), 0) AS amount, COALESCE(SUM(total), 0) AS total FROM (" + sumFrom + ") _sum";
        Map<String, Object> summary = jdbcTemplate.query(sumSql, rs -> {
            Map<String, Object> row = new LinkedHashMap<>();
            if (!rs.next()) {
                row.put("bills", 0);
                row.put("qty", 0d);
                row.put("amount", 0d);
                row.put("total", 0d);
                return row;
            }
            row.put("bills", rs.getLong("bills"));
            row.put("qty", rs.getDouble("qty"));
            row.put("amount", rs.getDouble("amount"));
            row.put("total", rs.getDouble("total"));
            return row;
        }, args.toArray());
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("items", pg.getItems());
        data.put("total", pg.getTotal());
        data.put("page", pg.getPage());
        data.put("size", pg.getSize());
        data.put("summary", summary);
        return data;
    }

    private String required(String value, String message) {
        if (value == null || value.trim().isEmpty()) {
            throw new RuntimeException(message);
        }
        return value.trim();
    }

    private String nz(String value) {
        return value == null ? "" : value;
    }

    private String asStr(Object value) {
        return value == null ? "" : value.toString();
    }
}
