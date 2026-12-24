package com.billing.sms;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class SmsService {

    private static final String TEMPLATE_PLACEHOLDER = "{#alp#}";
    private static final String DEFAULT_TEMPLATE =
            "Madhavan Paalagam\nMorning: {#alp#}\nEvening: {#alp#}\nTotal:{#alp#}\nThank you!";

    private final JdbcTemplate jdbcTemplate;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(8))
            .build();

    @PostConstruct
    public void ensureTable() {
        try {
            jdbcTemplate.execute(
                    "CREATE TABLE IF NOT EXISTS sms_settings ("
                            + "id BIGINT NOT NULL AUTO_INCREMENT, "
                            + "api_url VARCHAR(512) NOT NULL, "
                            + "api_key VARCHAR(128) NOT NULL, "
                            + "route VARCHAR(16) NOT NULL DEFAULT '2', "
                            + "sender VARCHAR(16) NOT NULL, "
                            + "template_id VARCHAR(64) NOT NULL, "
                            + "template_text TEXT NOT NULL, "
                            + "is_active INT NOT NULL DEFAULT 1, "
                            + "created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP, "
                            + "PRIMARY KEY (id)"
                            + ")"
            );
            Integer count = jdbcTemplate.queryForObject("SELECT COUNT(*) FROM sms_settings", Integer.class);
            if (count == null || count == 0) {
                jdbcTemplate.update(
                        "INSERT INTO sms_settings (api_url, api_key, route, sender, template_id, template_text, is_active) "
                                + "VALUES (?, ?, ?, ?, ?, ?, 1)",
                        "http://eriksonsms.jasxbill.in/api/smsapi",
                        "58eb7ca32fbd13dc55c899b3f3f4d904",
                        "2",
                        "INSTNE",
                        "1477179791964617673",
                        DEFAULT_TEMPLATE
                );
            }
        } catch (Exception e) {
            log.warn("Could not create sms_settings: {}", e.getMessage());
        }
    }

    public boolean isAutoSmsEnabled() {
        ensureTable();
        try {
            Integer n = jdbcTemplate.queryForObject(
                    "SELECT COUNT(*) FROM sms_settings WHERE is_active = 1",
                    Integer.class
            );
            return n != null && n > 0;
        } catch (Exception e) {
            return false;
        }
    }

    public void sendEveningMilkSms(String customerPhn, Long customerId, double eveningQty) {
        ensureTable();
        Map<String, Object> settings = activeSettings();
        if (settings == null) {
            return;
        }
        String number = digits(customerPhn);
        if (number.length() < 10 && customerId != null && customerId > 0) {
            number = digits(customerPhone(customerId));
        }
        if (number.length() < 10) {
            log.info("Skip milk SMS: no valid phone");
            return;
        }
        number = number.substring(number.length() - 10);
        double morningQty = todayMorningQty(customerId, number);
        double totalQty = morningQty + eveningQty;
        String message = fillTemplate(
                String.valueOf(settings.get("template_text")),
                fmtQty(morningQty),
                fmtQty(eveningQty),
                fmtQty(totalQty)
        );
        send(settings, number, message);
    }

    private String customerPhone(Long customerId) {
        try {
            List<String> rows = jdbcTemplate.query(
                    "SELECT phone_number FROM customers WHERE id = ?",
                    (rs, i) -> rs.getString(1),
                    customerId
            );
            return rows.isEmpty() ? "" : rows.get(0);
        } catch (Exception e) {
            return "";
        }
    }

    private Map<String, Object> activeSettings() {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT api_url, api_key, route, sender, template_id, template_text "
                        + "FROM sms_settings WHERE is_active = 1 ORDER BY id DESC LIMIT 1"
        );
        return rows.isEmpty() ? null : rows.get(0);
    }

    private double todayMorningQty(Long customerId, String last10) {
        try {
            if (customerId != null && customerId > 0) {
                Double qty = jdbcTemplate.queryForObject(
                        "SELECT COALESCE(SUM(d.qty), 0) FROM prod_bill a "
                                + "JOIN prod_bill_details d ON d.bill_id = a.id "
                                + "WHERE IFNULL(a.is_cancelled, 0) = 0 AND IFNULL(d.is_cancelled, 0) = 0 "
                                + "AND DATE(a.date) = CURDATE() "
                                + "AND IFNULL(a.milk_collect_time,'morning') = 'morning' "
                                + "AND a.customerId = ?",
                        Double.class,
                        customerId
                );
                return qty == null ? 0 : qty;
            }
            if (last10 == null || last10.length() < 10) {
                return 0;
            }
            Double qty = jdbcTemplate.queryForObject(
                    "SELECT COALESCE(SUM(d.qty), 0) FROM prod_bill a "
                            + "JOIN prod_bill_details d ON d.bill_id = a.id "
                            + "WHERE IFNULL(a.is_cancelled, 0) = 0 AND IFNULL(d.is_cancelled, 0) = 0 "
                            + "AND DATE(a.date) = CURDATE() "
                            + "AND IFNULL(a.milk_collect_time,'morning') = 'morning' "
                            + "AND RIGHT(REPLACE(REPLACE(REPLACE(IFNULL(a.cusPhn,''), '-', ''), ' ', ''), '+', ''), 10) = ?",
                    Double.class,
                    last10
            );
            return qty == null ? 0 : qty;
        } catch (Exception e) {
            log.warn("Morning qty lookup failed: {}", e.getMessage());
            return 0;
        }
    }

    private void send(Map<String, Object> settings, String number, String message) {
        try {
            String apiUrl = String.valueOf(settings.get("api_url")).trim();
            String sep = apiUrl.contains("?") ? "&" : "?";
            String url = apiUrl + sep
                    + "key=" + enc(settings.get("api_key"))
                    + "&route=" + enc(settings.get("route"))
                    + "&sender=" + enc(settings.get("sender"))
                    + "&number=" + enc(number)
                    + "&templateid=" + enc(settings.get("template_id"))
                    + "&sms=" + enc(message).replace("+", "%20");
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(12))
                    .GET()
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            log.info("Milk SMS to {} status={} body={}", number, response.statusCode(),
                    trimBody(response.body()));
        } catch (Exception e) {
            log.warn("Milk SMS failed for {}: {}", number, e.getMessage());
        }
    }

    private static String fillTemplate(String template, String morning, String evening, String total) {
        String text = template == null || template.isBlank() ? DEFAULT_TEMPLATE : template;
        for (String value : List.of(morning, evening, total)) {
            text = text.replaceFirst(Pattern.quote(TEMPLATE_PLACEHOLDER), Matcher.quoteReplacement(value));
        }
        return text;
    }

    private static String fmtQty(double value) {
        BigDecimal n = BigDecimal.valueOf(value).setScale(3, RoundingMode.HALF_UP).stripTrailingZeros();
        if (n.compareTo(BigDecimal.ZERO) == 0) {
            return "0";
        }
        return n.toPlainString();
    }

    private static String digits(String phone) {
        if (phone == null) {
            return "";
        }
        return phone.replaceAll("\\D", "");
    }

    private static String enc(Object value) {
        return URLEncoder.encode(value == null ? "" : String.valueOf(value), StandardCharsets.UTF_8);
    }

    private static String trimBody(String body) {
        if (body == null) {
            return "";
        }
        String t = body.trim();
        return t.length() > 200 ? t.substring(0, 200) : t;
    }
}
