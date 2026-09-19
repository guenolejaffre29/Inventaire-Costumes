import EmbeddedPostgres from "embedded-postgres";

const pg = new EmbeddedPostgres({
  databaseDir: "/tmp/claude-1000/-home-gjd-ClaudeTAF/41d0be87-b84c-481a-8716-52c6aebbfdc1/scratchpad/.tdb8",
  user: "test",
  password: "test",
  port: 55439,
  persistent: false,
});

await pg.initialise();
await pg.start();
await pg.createDatabase("test");
console.log("READY");

for (const s of ["SIGINT", "SIGTERM"]) {
  process.on(s, async () => {
    await pg.stop();
    process.exit(0);
  });
}

await new Promise(() => {});
