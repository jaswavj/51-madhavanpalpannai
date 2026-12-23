package com.billing.billlist;

import com.billing.core.response.ResponseDO;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/list")
public class BillListController {

    private final BillListService billListService;

    @GetMapping("/sales")
    public ResponseDO sales(@RequestParam String from,
                            @RequestParam String to,
                            @RequestParam(required = false) String q,
                            @RequestParam(required = false) String collectTime,
                            @RequestParam(defaultValue = "0") int page,
                            @RequestParam(defaultValue = "25") int size) {
        return ok(billListService.sales(from, to, q, collectTime, page, size));
    }

    @GetMapping("/purchases")
    public ResponseDO purchases(@RequestParam String from,
                                @RequestParam String to,
                                @RequestParam(required = false) String q,
                                @RequestParam(required = false) String collectTime,
                                @RequestParam(defaultValue = "0") int page,
                                @RequestParam(defaultValue = "25") int size) {
        return ok(billListService.purchases(from, to, q, collectTime, page, size));
    }

    private ResponseDO ok(Object data) {
        ResponseDO response = new ResponseDO();
        response.setSuccess(true);
        response.setData(data);
        return response;
    }
}
