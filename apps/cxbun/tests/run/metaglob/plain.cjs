let thrown;
try { import.meta.glob("./dir/*.ts", { eager: true }); } catch (e) { thrown = e.name + ": " + e.message; }
module.exports = [typeof import.meta.glob, Object.keys(import.meta.glob("./dir/*.ts")), thrown];
