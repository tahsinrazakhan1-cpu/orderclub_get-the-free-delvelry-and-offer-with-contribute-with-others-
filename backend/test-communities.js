const BASE_URL = "http://localhost:3000";

function check(label, passed, details = "") {
  const status = passed ? "PASS" : "FAIL";
  console.log(`[${status}] ${label}${details ? " — " + details : ""}`);
  if (!passed) {
    process.exitCode = 1;
  }
}

async function request(method, path, body = null, token = null) {
  const headers = { "Content-Type": "application/json" };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const options = { method, headers };
  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${BASE_URL}${path}`, options);
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}

async function runTests() {
  const uniqueSuffix = Date.now();
  const aaravEmail = `aarav.${uniqueSuffix}@example.com`;
  const priyaEmail = `priya.${uniqueSuffix}@example.com`;
  const password = "password123";

  // 1. Sign up and log in Aarav
  const aaravSignup = await request("POST", "/signup", {
    name: "Aarav",
    email: aaravEmail,
    password,
  });
  check("Aarav signup", aaravSignup.status === 201, `status ${aaravSignup.status}`);

  const aaravLogin = await request("POST", "/login", {
    email: aaravEmail,
    password,
  });
  check("Aarav login", aaravLogin.status === 200 && Boolean(aaravLogin.data?.token));
  const aaravToken = aaravLogin.data?.token;

  // 2. Sign up and log in Priya
  const priyaSignup = await request("POST", "/signup", {
    name: "Priya",
    email: priyaEmail,
    password,
  });
  check("Priya signup", priyaSignup.status === 201, `status ${priyaSignup.status}`);

  const priyaLogin = await request("POST", "/login", {
    email: priyaEmail,
    password,
  });
  check("Priya login", priyaLogin.status === 200 && Boolean(priyaLogin.data?.token));
  const priyaToken = priyaLogin.data?.token;

  // 3. Unauthenticated request is rejected with 401
  const unauthRes = await request("GET", "/communities");
  check("Unauthenticated GET /communities returns 401", unauthRes.status === 401);

  // 4. Aarav creates a community and gets a 6-char join_code
  const createRes = await request(
    "POST",
    "/communities",
    { name: "Hostel Block A", description: "Late night food orders" },
    aaravToken
  );
  const communityId = createRes.data?.id;
  const joinCode = createRes.data?.join_code;
  check(
    "Aarav creates community with join_code",
    createRes.status === 201 && typeof joinCode === "string" && joinCode.length === 6,
    `join_code: ${joinCode}`
  );

  // 5. Priya cannot view the community before joining (403)
  const forbiddenRes = await request("GET", `/communities/${communityId}`, null, priyaToken);
  check("Non-member GET /communities/:id returns 403", forbiddenRes.status === 403);

  // 6. Priya tries joining with a wrong code (404)
  const wrongCodeRes = await request(
    "POST",
    "/communities/join",
    { join_code: "WRONG1" },
    priyaToken
  );
  check("Wrong join_code returns 404", wrongCodeRes.status === 404);

  // 7. Priya joins using lowercase join_code (200)
  const joinRes = await request(
    "POST",
    "/communities/join",
    { join_code: joinCode.toLowerCase() },
    priyaToken
  );
  check("Priya joins with lowercase join_code", joinRes.status === 200);

  // 8. Priya tries to join the same community again (409)
  const duplicateJoinRes = await request(
    "POST",
    "/communities/join",
    { join_code: joinCode },
    priyaToken
  );
  check("Duplicate join returns 409", duplicateJoinRes.status === 409);

  // 9. Priya lists her communities and sees member_count = 2 and role = 'member'
  const listRes = await request("GET", "/communities", null, priyaToken);
  const joinedCommunity = Array.isArray(listRes.data)
    ? listRes.data.find((c) => c.id === communityId)
    : null;
  check(
    "GET /communities shows Priya's community with role and member_count",
    listRes.status === 200 &&
      joinedCommunity?.role === "member" &&
      joinedCommunity?.member_count === 2
  );

  // 10. Priya views community details and sees both members
  const detailRes = await request("GET", `/communities/${communityId}`, null, priyaToken);
  check(
    "GET /communities/:id returns details and 2 members",
    detailRes.status === 200 &&
      Array.isArray(detailRes.data?.members) &&
      detailRes.data.members.length === 2
  );
}

runTests().catch((error) => {
  console.error("Test script failed to run:", error.message);
  process.exitCode = 1;
});
