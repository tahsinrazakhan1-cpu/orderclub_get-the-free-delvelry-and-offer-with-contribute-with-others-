const pool = require("./db");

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

  try {
    // 1. Sign up and log in Aarav (leader), Priya, and Rohan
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
      { name: "Hostel Block C", description: "Night canteen orders" },
      aarav.token
    );
    const communityId = commRes.data?.id;
    const joinRes = await request(
      "POST",
      "/communities/join",
      { join_code: commRes.data?.join_code },
      priya.token
    );
    check(
      "Aarav creates community and Priya joins",
      commRes.status === 201 && joinRes.status === 200
    );

    // 3. Aarav creates a group (target 1000)
    const groupRes = await request(
      "POST",
      `/communities/${communityId}/groups`,
      { title: "Dinner Order", store: "Zomato", target_amount: 1000 },
      aarav.token
    );
    const groupId = groupRes.data?.id;
    check("Aarav creates group with target 1000", groupRes.status === 201);

    // 4. Aarav adds Momos (price 150, quantity 2) = 300
    const aaravItemRes = await request(
      "POST",
      `/groups/${groupId}/items`,
      { name: "Momos", price: 150, quantity: 2 },
      aarav.token
    );
    const aaravItemId = aaravItemRes.data?.item?.id;
    check(
      "Aarav adds Momos (300)",
      aaravItemRes.status === 201 &&
        aaravItemRes.data?.item?.price === 150 &&
        aaravItemRes.data?.total === 300
    );

    // 5. Priya adds Biryani (price 250, quantity 3) = 750
    const priyaItemRes = await request(
      "POST",
      `/groups/${groupId}/items`,
      { name: "Biryani", price: 250, quantity: 3 },
      priya.token
    );
    const priyaItemId = priyaItemRes.data?.item?.id;
    check(
      "Priya adds Biryani (750) -> total 1050, remaining 0, targetReached true",
      priyaItemRes.status === 201 &&
        priyaItemRes.data?.total === 1050 &&
        priyaItemRes.data?.remaining === 0 &&
        priyaItemRes.data?.targetReached === true
    );

    // 6. GET /groups/:id shows total 1050, remaining 0, targetReached true, subtotals Aarav 300 & Priya 750
    const groupDetailRes = await request("GET", `/groups/${groupId}`, null, aarav.token);
    check(
      "GET /groups/:id shows correct total and per-member subtotals",
      groupDetailRes.status === 200 &&
        groupDetailRes.data?.total === 1050 &&
        groupDetailRes.data?.remaining === 0 &&
        groupDetailRes.data?.targetReached === true &&
        groupDetailRes.data?.memberSubtotals?.Aarav === 300 &&
        groupDetailRes.data?.memberSubtotals?.Priya === 750
    );

    // 7. GET /communities/:id/groups shows total 1050 and 2 members
    const groupListRes = await request(
      "GET",
      `/communities/${communityId}/groups`,
      null,
      aarav.token
    );
    const listedGroup = groupListRes.data?.find((g) => g.id === groupId);
    check(
      "GET /communities/:id/groups shows total 1050 and 2 members",
      groupListRes.status === 200 &&
        listedGroup?.total === 1050 &&
        listedGroup?.member_count === 2
    );

    // 8. GET /groups/:id/my-items returns only Priya's item and subtotal 750
    const priyaMyItemsRes = await request(
      "GET",
      `/groups/${groupId}/my-items`,
      null,
      priya.token
    );
    check(
      "GET /groups/:id/my-items returns only Priya's item and subtotal 750",
      priyaMyItemsRes.status === 200 &&
        priyaMyItemsRes.data?.items?.length === 1 &&
        priyaMyItemsRes.data?.items[0]?.name === "Biryani" &&
        priyaMyItemsRes.data?.subtotal === 750
    );

    // 9. Rohan (non-member) cannot add an item (403)
    const rohanAddRes = await request(
      "POST",
      `/groups/${groupId}/items`,
      { name: "Samosa", price: 20, quantity: 2 },
      rohan.token
    );
    check("Rohan (non-member) cannot add item (403)", rohanAddRes.status === 403);

    // 10. Invalid items fail with 400
    const badInputs = [
      { label: "empty name", body: { name: "   ", price: 100, quantity: 1 } },
      { label: "price 0", body: { name: "Tea", price: 0, quantity: 1 } },
      { label: "negative price", body: { name: "Tea", price: -10, quantity: 1 } },
      { label: "quantity 0", body: { name: "Tea", price: 20, quantity: 0 } },
      { label: "quantity 1.5", body: { name: "Tea", price: 20, quantity: 1.5 } },
    ];
    for (const testCase of badInputs) {
      const badRes = await request(
        "POST",
        `/groups/${groupId}/items`,
        testCase.body,
        aarav.token
      );
      check(`Invalid item (${testCase.label}) returns 400`, badRes.status === 400);
    }

    // 11. Adding to a non-existent group id returns 404
    const missingGroupRes = await request(
      "POST",
      "/groups/999999/items",
      { name: "Tea", price: 20, quantity: 1 },
      aarav.token
    );
    check("Adding item to non-existent group returns 404", missingGroupRes.status === 404);

    // 12. Priya cannot delete Aarav's item (403)
    const priyaDeleteAaravRes = await request(
      "DELETE",
      `/cart-items/${aaravItemId}`,
      null,
      priya.token
    );
    check("Priya cannot delete Aarav's item (403)", priyaDeleteAaravRes.status === 403);

    // 13. Priya deletes her own item; total becomes 300, remaining 700, targetReached false
    const priyaDeleteOwnRes = await request(
      "DELETE",
      `/cart-items/${priyaItemId}`,
      null,
      priya.token
    );
    check(
      "Priya deletes her own item -> total 300, remaining 700, targetReached false",
      priyaDeleteOwnRes.status === 200 &&
        priyaDeleteOwnRes.data?.total === 300 &&
        priyaDeleteOwnRes.data?.remaining === 700 &&
        priyaDeleteOwnRes.data?.targetReached === false
    );

    // 14. Aarav (leader) can delete any member's item
    const priyaSecondItemRes = await request(
      "POST",
      `/groups/${groupId}/items`,
      { name: "Gulab Jamun", price: 80, quantity: 1 },
      priya.token
    );
    const secondItemId = priyaSecondItemRes.data?.item?.id;
    const leaderDeleteRes = await request(
      "DELETE",
      `/cart-items/${secondItemId}`,
      null,
      aarav.token
    );
    check("Aarav (leader) can delete Priya's item", leaderDeleteRes.status === 200);

    // 15. Deleting an item id that doesn't exist returns 404
    const missingItemRes = await request(
      "DELETE",
      "/cart-items/999999",
      null,
      aarav.token
    );
    check("Deleting non-existent item returns 404", missingItemRes.status === 404);

    // 16. Lock test: set group status to 'locked' via db.js, then add and delete return 400
    await pool.query("UPDATE group_orders SET status = 'locked' WHERE id = $1", [groupId]);

    const lockedAddRes = await request(
      "POST",
      `/groups/${groupId}/items`,
      { name: "Coffee", price: 50, quantity: 1 },
      aarav.token
    );
    const lockedDeleteRes = await request(
      "DELETE",
      `/cart-items/${aaravItemId}`,
      null,
      aarav.token
    );
    check(
      "Locked group rejects add (400) and delete (400)",
      lockedAddRes.status === 400 && lockedDeleteRes.status === 400
    );
  } finally {
    await pool.end();
  }
}

runTests().catch((error) => {
  console.error("Test script failed to run:", error.message);
  process.exitCode = 1;
});
