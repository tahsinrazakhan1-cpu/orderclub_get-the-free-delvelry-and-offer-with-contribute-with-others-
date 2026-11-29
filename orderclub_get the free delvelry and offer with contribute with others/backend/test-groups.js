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

async function signupAndLogin(name, email, password) {
  await request("POST", "/signup", { name, email, password });
  const loginRes = await request("POST", "/login", { email, password });
  return loginRes.data;
}

async function runTests() {
  const unique = Date.now();
  const password = "password123";

  // 1. Sign up and log in Aarav, Priya, and Rohan
  const aarav = await signupAndLogin("Aarav", `aarav.${unique}@example.com`, password);
  const priya = await signupAndLogin("Priya", `priya.${unique}@example.com`, password);
  const rohan = await signupAndLogin("Rohan", `rohan.${unique}@example.com`, password);
  check(
    "Sign up and log in Aarav, Priya, and Rohan",
    Boolean(aarav?.token && priya?.token && rohan?.token)
  );

  // 2. Aarav creates a community; Priya joins; Rohan does not
  const commRes = await request(
    "POST",
    "/communities",
    { name: "Hostel Wing B", description: "Group food orders" },
    aarav.token
  );
  const communityId = commRes.data?.id;
  const joinCode = commRes.data?.join_code;

  const priyaJoin = await request(
    "POST",
    "/communities/join",
    { join_code: joinCode },
    priya.token
  );
  check(
    "Aarav creates community and Priya joins",
    commRes.status === 201 && priyaJoin.status === 200
  );

  // 3. Aarav creates a group (target 1000, delivery fee 40) and becomes leader
  const group1Res = await request(
    "POST",
    `/communities/${communityId}/groups`,
    {
      title: "Midnight Blinkit Run",
      store: "Blinkit",
      target_amount: 1000,
      delivery_fee: 40,
      pickup_point: "Main Gate",
    },
    aarav.token
  );
  const group1Id = group1Res.data?.id;
  check(
    "Aarav creates group and becomes leader",
    group1Res.status === 201 &&
      group1Res.data?.leader_id === aarav.user.id &&
      group1Res.data?.target_amount === 1000 &&
      group1Res.data?.delivery_fee === 40
  );

  // 4. Creating a group with an empty title fails (400)
  const emptyTitleRes = await request(
    "POST",
    `/communities/${communityId}/groups`,
    { title: "   ", store: "Zomato", target_amount: 500 },
    aarav.token
  );
  check("Empty title returns 400", emptyTitleRes.status === 400);

  // 5. Creating a group with target_amount 0 fails (400)
  const zeroTargetRes = await request(
    "POST",
    `/communities/${communityId}/groups`,
    { title: "Lunch Order", store: "Zomato", target_amount: 0 },
    aarav.token
  );
  check("target_amount 0 returns 400", zeroTargetRes.status === 400);

  // 6. Priya (a member) can create a group too
  const group2Res = await request(
    "POST",
    `/communities/${communityId}/groups`,
    { title: "Evening Chai & Snacks", store: "Swiggy", target_amount: 600 },
    priya.token
  );
  check(
    "Priya (member) can create a group",
    group2Res.status === 201 && group2Res.data?.leader_id === priya.user.id
  );

  // 7. Rohan (non-member) cannot create a group (403) or list groups (403)
  const rohanCreateRes = await request(
    "POST",
    `/communities/${communityId}/groups`,
    { title: "Sneaky Order", store: "Blinkit", target_amount: 500 },
    rohan.token
  );
  const rohanListRes = await request(
    "GET",
    `/communities/${communityId}/groups`,
    null,
    rohan.token
  );
  check(
    "Rohan (non-member) gets 403 on create and list",
    rohanCreateRes.status === 403 && rohanListRes.status === 403
  );

  // 8. GET /communities/:id/groups returns both groups with total 0, remaining = target, targetReached false
  const listRes = await request(
    "GET",
    `/communities/${communityId}/groups`,
    null,
    aarav.token
  );
  const allValid =
    listRes.status === 200 &&
    Array.isArray(listRes.data) &&
    listRes.data.length === 2 &&
    listRes.data.every(
      (g) => g.total === 0 && g.remaining === g.target_amount && g.targetReached === false
    );
  check("GET /communities/:id/groups returns both groups with total 0", allValid);

  // 9. ?status=open returns the groups, ?status=locked returns none
  const openRes = await request(
    "GET",
    `/communities/${communityId}/groups?status=open`,
    null,
    priya.token
  );
  const lockedRes = await request(
    "GET",
    `/communities/${communityId}/groups?status=locked`,
    null,
    priya.token
  );
  check(
    "?status=open returns 2 groups and ?status=locked returns 0",
    openRes.status === 200 &&
      openRes.data?.length === 2 &&
      lockedRes.status === 200 &&
      lockedRes.data?.length === 0
  );

  // 10. GET /groups/:id returns correct details for a member and 403 for Rohan
  const detailMemberRes = await request("GET", `/groups/${group1Id}`, null, priya.token);
  const detailRohanRes = await request("GET", `/groups/${group1Id}`, null, rohan.token);
  check(
    "GET /groups/:id works for member (200) and blocks Rohan (403)",
    detailMemberRes.status === 200 &&
      detailMemberRes.data?.leader_name === "Aarav" &&
      Array.isArray(detailMemberRes.data?.items) &&
      detailMemberRes.data.items.length === 0 &&
      detailRohanRes.status === 403
  );

  // 11. A group id that doesn't exist returns 404
  const notFoundRes = await request("GET", "/groups/999999", null, aarav.token);
  check("Non-existent group id returns 404", notFoundRes.status === 404);
}

runTests().catch((error) => {
  console.error("Test script failed to run:", error.message);
  process.exitCode = 1;
});
