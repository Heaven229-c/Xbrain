import { assertRdsEnv } from "../rds/sequelize.js";
import { sequelize } from "../rds/index.js";
import "../rds/models.js";

const args = new Set(process.argv.slice(2));
const allowAlter = args.has("--alter");
const allowForce = args.has("--force");

if (allowForce && process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run sequelize.sync({ force: true }) in production.");
}

try {
    assertRdsEnv();
    await sequelize.authenticate();
    console.log("RDS connection OK");

    await sequelize.sync({
        alter: allowAlter,
        force: allowForce,
    });

    console.log(
        allowForce
            ? "RDS schema recreated"
            : allowAlter
              ? "RDS schema synchronized with ALTER"
              : "RDS schema verified/created without destructive changes",
    );
} catch (error) {
    console.error("RDS sync failed:", error);
    process.exitCode = 1;
} finally {
    await sequelize.close();
}
