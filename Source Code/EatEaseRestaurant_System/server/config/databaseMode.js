import dotenv from "dotenv";

dotenv.config();

export function isRdsMode() {
    return process.env.DB_DRIVER === "rds";
}
