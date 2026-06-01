import express from "express";
import cors from "cors";
import dotenv from "dotenv";
dotenv.config();
import cookieParser from "cookie-parser";
import morgan from "morgan";
import helmet from "helmet";
import http from "http";
import { Server } from "socket.io";
import connectDB from "./config/connectDB.js";
import connectRDS from "./config/connectRDS.js";
import { isRdsMode } from "./config/databaseMode.js";
import userRouter from "./route/user.route.js";
import categoryRouter from "./route/category.route.js";
import subCategoryRouter from "./route/subCategory.route.js";
import uploadRouter from "./route/upload.route.js";
import productRouter from "./route/product.route.js";
import voucherRouter from './route/voucher.route.js';
import tableRouter from './route/table.route.js';
import bookingRouter from './route/booking.route.js';
import tableAuthRouter from './route/tableAuth.route.js';
import tableOrderRouter from './route/tableOrder.route.js';
import chatRouter from './route/chat.route.js';
import supportChatRouter from './route/supportChat.route.js';
import customerRouter from './route/customer.route.js';
import kitchenRouter from './route/kitchen.route.js';
import { registerSupportChatSocket } from "./socket/supportChat.socket.js";
import { registerKitchenSocket } from "./socket/kitchen.socket.js";
import serviceRequestRouter from './route/serviceRequest.route.js';
import paymentRouter from './route/payment.route.js';
import reportRouter from './route/report.route.js';

import { handleStripeWebhook } from './controllers/tableOrder.controller.js';
import { handleStripeWebhook as rdsTableOrderStripeWebhook } from './controllers/rds/tableOrder.rds.controller.js';

const app = express();
const httpServer = http.createServer(app);
const isProduction = process.env.NODE_ENV === "production";

app.set("trust proxy", 1);
app.disable("x-powered-by");

// Danh sách các origin được phép — đọc từ env (có thể có nhiều, ngăn cách bằng dấu phẩy)
const getAllowedOrigins = () => {
    const raw = [
        process.env.FRONTEND_URL,
        process.env.CLIENT_URL,
        process.env.ALLOWED_ORIGINS,
    ]
        .filter(Boolean)
        .join(",");

    const origins = raw.split(",").map((u) => u.trim()).filter(Boolean);
    return [...new Set(origins.length > 0 ? origins : ["http://localhost:5173"])];
};

const isAllowedOrigin = (origin) => {
    if (!origin) return true;

    const allowed = getAllowedOrigins();
    if (allowed.includes(origin)) return true;

    return !isProduction && origin.endsWith(".vercel.app");
};

const corsOptions = {
    origin: (origin, callback) => {
        if (isAllowedOrigin(origin)) return callback(null, true);

        const allowed = getAllowedOrigins();
        
        // cho phép request không có origin (server-to-server, Postman, curl)
        if (!origin) {
            callback(null, true);
            return;
        }
        
        // Kiểm tra nếu origin nằm trong danh sách allowed
        if (allowed.includes(origin)) {
            callback(null, true);
            return;
        }
        
        // Cho phép tất cả subdomain của Vercel (*.vercel.app)
        if (!isProduction && origin.endsWith('.vercel.app')) {
            callback(null, true);
            return;
        }
        
        console.warn('[CORS] Blocked origin:', origin);
        callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
};

// Socket.io
const io = new Server(httpServer, {
    cors: {
        origin: (origin, callback) => {
            if (isAllowedOrigin(origin)) return callback(null, true);

            const allowed = getAllowedOrigins();
            
            // cho phép request không có origin
            if (!origin) {
                callback(null, true);
                return;
            }
            
            // Kiểm tra nếu origin nằm trong danh sách allowed
            if (allowed.includes(origin)) {
                callback(null, true);
                return;
            }
            
            // Cho phép tất cả subdomain của Vercel (*.vercel.app)
            if (!isProduction && origin.endsWith('.vercel.app')) {
                callback(null, true);
                return;
            }
            
            callback(new Error('Not allowed by CORS'));
        },
        methods: ['GET', 'POST'],
        credentials: true,
    },
});
registerSupportChatSocket(io);
registerKitchenSocket(io);

// Gắn io vào app để dùng trong controllers
app.set('io', io);

app.use(cors(corsOptions));

// Middleware để lưu raw body cho webhook Stripe
app.use((req, res, next) => {
    const isWebhook = req.originalUrl === '/api/stripe/webhook' ||
                      req.originalUrl === '/api/table-order/stripe-webhook';
    if (isWebhook) {
        let data = '';
        req.setEncoding('utf8');
        req.on('data', chunk => {
            data += chunk;
        });
        req.on('end', () => {
            req.rawBody = data;
            try {
                req.body = JSON.parse(data);
            } catch (error) {
                console.error('Error parsing webhook JSON:', error);
                req.body = {};
            }
            next();
        });
    } else {
        express.json({ limit: process.env.JSON_BODY_LIMIT || "1mb" })(req, res, next);
    }
});

app.use(cookieParser());
app.use(morgan(isProduction ? 'combined' : 'dev'));
app.use(
    helmet({
        crossOriginResourcePolicy: false,
    }),
);

const PORT = process.env.PORT || 8080;

app.get("/", (req, res) => {
    res.json({ message: "EatEase Server running on port " + PORT });
});

app.get("/health", (req, res) => {
    res.status(200).json({
        status: "ok",
        service: "eatease-api",
        database: isRdsMode() ? "rds" : "mongo",
        uptime: process.uptime(),
    });
});

// === API ROUTES ===
app.use('/api/user', userRouter);
app.use('/api/category', categoryRouter);
app.use('/api/sub-category', subCategoryRouter);
app.use('/api/file', uploadRouter);
app.use('/api/product', productRouter);
app.use('/api/voucher', voucherRouter);
app.use('/api/table', tableRouter);
app.use('/api/booking', bookingRouter);
app.use('/api/table-auth', tableAuthRouter);
app.use('/api/table-order', tableOrderRouter);
app.use('/api/chat', chatRouter);
app.use('/api/support', supportChatRouter);
app.use('/api/customer', customerRouter);
app.use('/api/kitchen', kitchenRouter);
import orderRouter from './route/order.route.js';
app.use('/api/order', orderRouter);
app.use('/api/service-request', serviceRequestRouter);
app.use('/api/payment', paymentRouter);
app.use('/api/report', reportRouter);

// Legacy Stripe webhook path (for Stripe CLI and production compatibility)
app.post('/api/stripe/webhook', isRdsMode() ? rdsTableOrderStripeWebhook : handleStripeWebhook);


const startServer = async () => {
    if (isRdsMode()) {
        await connectRDS();
        if (process.env.MONGODB_URL) {
            await connectDB();
            console.log("Legacy MongoDB connection OK for workflows not yet RDS-backed");
        } else {
            console.warn("DB_DRIVER=rds without MONGODB_URL: legacy-only workflows will return 501 or fail until migrated.");
        }
    } else {
        await connectDB();
    }

    httpServer.listen(PORT, () => {
        console.log("EatEase Server is running on port", PORT);
    });
};

startServer().catch((error) => {
    console.error("Failed to start server:", error);
    process.exit(1);
});
