import dotenv from "dotenv";
import { Sequelize } from "sequelize";

dotenv.config();

const required = ["RDS_DB_NAME", "RDS_USERNAME", "RDS_PASSWORD", "RDS_HOST"];

export function assertRdsEnv() {
    const missing = required.filter((name) => !process.env[name]);
    if (missing.length > 0) {
        throw new Error(`Missing RDS environment variables: ${missing.join(", ")}`);
    }
}

export function createSequelize() {
    return new Sequelize(
        process.env.RDS_DB_NAME || "eatease_placeholder",
        process.env.RDS_USERNAME || "placeholder",
        process.env.RDS_PASSWORD || "placeholder",
        {
            host: process.env.RDS_HOST || "localhost",
            port: Number(process.env.RDS_PORT || 3306),
            dialect: "mysql",
            logging: process.env.RDS_SQL_LOGGING === "true" ? console.log : false,
            pool: {
                max: Number(process.env.RDS_POOL_MAX || 10),
                min: Number(process.env.RDS_POOL_MIN || 0),
                acquire: Number(process.env.RDS_POOL_ACQUIRE_MS || 30000),
                idle: Number(process.env.RDS_POOL_IDLE_MS || 10000),
            },
            dialectOptions: {
                ssl: process.env.RDS_SSL === "true" ? { minVersion: "TLSv1.2" } : undefined,
            },
            define: {
                underscored: true,
                timestamps: true,
            },
        },
    );
}

const sequelize = createSequelize();

export default sequelize;
