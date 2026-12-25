import { app } from "./app.ts";
app.listen(Number(process.env.PORT || 4000), () =>
  console.log("NEXUS API ready"),
);
