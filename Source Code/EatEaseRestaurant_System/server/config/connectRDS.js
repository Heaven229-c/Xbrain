import { connectRds } from "../rds/index.js";

async function connectRDS() {
    try {
        await connectRds();
        console.log("RDS MySQL connection OK");
    } catch (error) {
        console.log("RDS MySQL connect error", error);
        process.exit(1);
    }
}

export default connectRDS;
