package com.stockflow.ai.api;

import com.stockflow.ai.dto.AiChatRequest;
import com.stockflow.ai.dto.AiChatResponse;
import com.stockflow.ai.service.AiChatRateLimiter;
import com.stockflow.ai.service.GeminiChatService;
import com.stockflow.auth.security.ClientIpResolver;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/ai")
public class AiChatController {

    // Câu hỏi dài tốn nhiều token; 1000 ký tự đủ cho mọi câu hỏi tư vấn thông thường.
    static final int MAX_MESSAGE_LENGTH = 1000;

    private final GeminiChatService chatService;
    private final AiChatRateLimiter rateLimiter;
    private final ClientIpResolver clientIps;

    public AiChatController(GeminiChatService chatService, AiChatRateLimiter rateLimiter, ClientIpResolver clientIps) {
        this.chatService = chatService;
        this.rateLimiter = rateLimiter;
        this.clientIps = clientIps;
    }

    @PostMapping("/chat")
    public ResponseEntity<AiChatResponse> chat(@RequestBody AiChatRequest request, HttpServletRequest http) {
        if (request == null || request.getMessage() == null || request.getMessage().trim().isEmpty()) {
            return ResponseEntity.badRequest().body(new AiChatResponse("Vui lòng nhập câu hỏi để được trợ lý AI tư vấn.", false));
        }
        String message = request.getMessage().trim();
        if (message.length() > MAX_MESSAGE_LENGTH) {
            return ResponseEntity.badRequest().body(new AiChatResponse(
                    "Câu hỏi quá dài. Bạn rút gọn dưới " + MAX_MESSAGE_LENGTH + " ký tự giúp mình nhé.", false));
        }
        // Kiểm tra sau validation để câu hỏi rỗng hoặc quá dài không tiêu tốn lượt của người dùng.
        if (!rateLimiter.tryAcquire(clientIps.resolve(http))) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(new AiChatResponse(
                    "Bạn đang hỏi hơi nhanh. Vui lòng chờ khoảng một phút rồi hỏi tiếp nhé.", false));
        }
        return ResponseEntity.ok(chatService.chat(message));
    }
}
