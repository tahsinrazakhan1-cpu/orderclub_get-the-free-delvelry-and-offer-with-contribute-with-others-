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

  // 1. Create 3 users: Aarav (leader), Priya, Vikram
  const aarav = await signupAndLogin("Aarav", `aarav.${unique}@example.com`, password);
  const priya = await signupAndLogin("Priya", `priya.${unique}@example.com`, password);
  const vikram = await signupAndLogin("Vikram", `vikram.${unique}@example.com`, password);
  check(
    "Sign up and log in Aarav, Priya, and Vikram",
    Boolean(aarav?.token && priya?.token && vikram?.token)
  );

  // 2. Aarav creates community; Priya and Vikram join
  const commRes = await request(
    "POST",
    "/communities",
    { name: "Hostel Block D", description: "Dinner splits" },
    aarav.token
  );
  const communityId = commRes.data?.id;
  await request("POST", "/communities/join", { join_code: commRes.data?.join_code }, priya.token);
  await request("POST", "/communities/join", { join_code: commRes.data?.join_code }, vikram.token);

  // 3. Aarav creates a group with delivery_fee = 100 and target_amount = 1000
  const groupRes = await request(
    "POST",
    `/communities/${communityId}/groups`,
    { title: "Pizza Split", store: "Dominos", target_amount: 1000, delivery_fee: 100 },
    aarav.token
  );
  const groupId = groupRes.data?.id;
  check("Group created with delivery_fee 100", groupRes.status === 201);

  // 4. Locking an empty group fails with 400
  const emptyLockRes = await request("POST", `/groups/${groupId}/lock`, null, aarav.token);
  check("Locking empty group returns 400", emptyLockRes.status === 400);

  // 5. GET /groups/:id/payments while still open returns 400
  const openPaymentsRes = await request("GET", `/groups/${groupId}/payments`, null, priya.token);
  check("GET /payments while open returns 400", openPaymentsRes.status === 400);

  // 6. All 3 members add items (100 each)
  await request("POST", `/groups/${groupId}/items`, { name: "Garlic Bread", price: 100, quantity: 1 }, aarav.token);
  await request("POST", `/groups/${groupId}/items`, { name: "Pasta", price: 100, quantity: 1 }, priya.token);
  await request("POST", `/groups/${groupId}/items`, { name: "Coke", price: 100, quantity: 1 }, vikram.token);

  // 7. Non-leader (Priya) cannot lock (403)
  const priyaLockRes = await request("POST", `/groups/${groupId}/lock`, null, priya.token);
  check("Non-leader lock returns 403", priyaLockRes.status === 403);

  // 8. Aarav locks the group -> delivery_fee 100 split among 3 gives 33.34, 33.33, 33.33
  const lockRes = await request("POST", `/groups/${groupId}/lock`, null, aarav.token);
  const amounts = lockRes.data?.payments?.map((p) => p.amount_owed);
  check(
    "Lock splits 100 delivery fee cleanly (133.34, 133.33, 133.33) and grandTotal = 400",
    lockRes.status === 200 &&
      lockRes.data?.grandTotal === 400 &&
      lockRes.data?.targetReached === false &&
      amounts?.[0] === 133.34 &&
      amounts?.[1] === 133.33 &&
      amounts?.[2] === 133.33,
    `amounts: ${JSON.stringify(amounts)}`
  );

  // 9. Locking again fails with 400
  const relockRes = await request("POST", `/groups/${groupId}/lock`, null, aarav.token);
  check("Re-locking returns 400", relockRes.status === 400);

  // 10. Priya can view payments
  const paymentsRes = await request("GET", `/groups/${groupId}/payments`, null, priya.token);
  check(
    "Member can view payments (totalPending 400, totalCollected 0)",
    paymentsRes.status === 200 &&
      paymentsRes.data?.totalCollected === 0 &&
      paymentsRes.data?.totalPending === 400
  );

  // 11. Priya cannot mark paid (403); Aarav marks Priya paid (200)
  const priyaMarkRes = await request(
    "POST",
    `/groups/${groupId}/payments/${priya.user.id}/mark-paid`,
    { paid: true },
    priya.token
  );
  const aaravMarkRes = await request(
    "POST",
    `/groups/${groupId}/payments/${priya.user.id}/mark-paid`,
    { paid: true },
    aarav.token
  );
  check(
    "Leader marks Priya paid; non-leader gets 403",
    priyaMarkRes.status === 403 &&
      aaravMarkRes.status === 200 &&
      aaravMarkRes.data?.payment?.paid === true &&
      aaravMarkRes.data?.totalCollected === 133.33 &&
      aaravMarkRes.data?.totalPending === 266.67
  );

  // 12. Aarav unmarks Priya paid -> paid_at becomes null
  const unmarkRes = await request(
    "POST",
    `/groups/${groupId}/payments/${priya.user.id}/mark-paid`,
    { paid: false },
    aarav.token
  );
  check(
    "Leader can unmark paid (paid_at = null)",
    unmarkRes.status === 200 &&
      unmarkRes.data?.payment?.paid === false &&
      unmarkRes.data?.payment?.paid_at === null &&
      unmarkRes.data?.totalCollected === 0
  );

  // 13. Status transitions: locked -> delivered (400), locked -> ordered (200), ordered -> delivered (200)
  const skipStatusRes = await request(
    "POST",
    `/groups/${groupId}/status`,
    { status: "delivered" },
    aarav.token
  );
  const orderedRes = await request(
    "POST",
    `/groups/${groupId}/status`,
    { status: "ordered" },
    aarav.token
  );
  const deliveredRes = await request(
    "POST",
    `/groups/${groupId}/status`,
    { status: "delivered" },
    aarav.token
  );
  check(
    "Status moves strictly locked -> ordered -> delivered",
    skipStatusRes.status === 400 &&
      orderedRes.status === 200 &&
      orderedRes.data?.status === "ordered" &&
      deliveredRes.status === 200 &&
      deliveredRes.data?.status === "delivered"
  );
}

runTests().catch((error) => {
  console.error("Test script failed to run:", error.message);
  process.exitCode = 1;
});
