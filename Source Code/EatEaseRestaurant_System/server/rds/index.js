import sequelize from "./sequelize.js";
import rdsModels from "./models.js";

export { sequelize, rdsModels };

export async function connectRds() {
    const { assertRdsEnv } = await import("./sequelize.js");
    assertRdsEnv();
    await sequelize.authenticate();
    return sequelize;
}
