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

  // 1. Sign up and log in User A, User B, and User C
  const userA = await signupAndLogin("User A", `usera.${unique}@example.com`, password);
  const userB = await signupAndLogin("User B", `userb.${unique}@example.com`, password);
  const userC = await signupAndLogin("User C", `userc.${unique}@example.com`, password);
  check(
    "Sign up and log in User A, User B, and User C",
    Boolean(userA?.token && userB?.token && userC?.token)
  );

  // 2. Unauthenticated calls return 401
  const unauthSearch = await request("GET", "/places/search?q=place");
  const unauthFeed = await request("GET", "/feed");
  const unauthSetPlace = await request("POST", "/me/place", { create: { name: "Test" } });
  check(
    "Unauthenticated calls return 401",
    unauthSearch.status === 401 &&
      unauthFeed.status === 401 &&
      unauthSetPlace.status === 401
  );

  // 3. /feed returns 400 for a user with no home place
  const noPlaceFeed = await request("GET", "/feed", null, userA.token);
  check("/feed returns 400 when user has no home place", noPlaceFeed.status === 400);

  // 4. User A creates a place called "Place One <unique>" and gets a join code
  const placeOneName = `Place One ${unique}`;
  const createOneRes = await request(
    "POST",
    "/me/place",
    { create: { name: placeOneName, description: "Test place 1" } },
    userA.token
  );
  const placeOneId = createOneRes.data?.homePlace?.id;
  const placeOneCode = createOneRes.data?.join_code;
  check(
    "User A creates Place One and gets a join code",
    createOneRes.status === 201 && Boolean(placeOneId && placeOneCode)
  );

  // 5. Creating "place  one <unique>" (different spacing and case) fails with 409
  const dupCreateRes = await request(
    "POST",
    "/me/place",
    { create: { name: `  place   one ${unique} ` } },
    userB.token
  );
  check("Normalized duplicate place name fails with 409", dupCreateRes.status === 409);

  // 6. Search "place" finds it, without returning the join code
  const searchRes = await request("GET", "/places/search?q=place", null, userB.token);
  const foundOne = Array.isArray(searchRes.data)
    ? searchRes.data.find((p) => p.id === placeOneId)
    : null;
  check(
    "Search finds Place One without returning join_code",
    searchRes.status === 200 && Boolean(foundOne) && foundOne.join_code === undefined
  );

  // 7. User B joining with a wrong code fails, with the right code works
  const wrongJoinRes = await request(
    "POST",
    "/me/place",
    { communityId: placeOneId, joinCode: "WRONG1" },
    userB.token
  );
  const rightJoinRes = await request(
    "POST",
    "/me/place",
    { communityId: placeOneId, joinCode: placeOneCode.toLowerCase() },
    userB.token
  );
  check(
    "User B wrong join code fails (400), right code works (200)",
    wrongJoinRes.status === 400 &&
      rightJoinRes.status === 200 &&
      rightJoinRes.data?.homePlace?.id === placeOneId
  );

  // 8. User C creates a different place, "Place Two <unique>"
  const createTwoRes = await request(
    "POST",
    "/me/place",
    { create: { name: `Place Two ${unique}` } },
    userC.token
  );
  const placeTwoId = createTwoRes.data?.homePlace?.id;
  check("User C creates Place Two", createTwoRes.status === 201 && Boolean(placeTwoId));

  // 9. Invalid store value is rejected (400)
  const badStoreRes = await request(
    "POST",
    `/communities/${placeOneId}/groups`,
    { title: "Bad Store Order", store: "RandomInvalidStore", target_amount: 500 },
    userA.token
  );
  check("Invalid store value is rejected (400)", badStoreRes.status === 400);

  // 10. User A creates a Blinkit group (target 1000, delivery fee 40)
  const groupRes = await request(
    "POST",
    `/communities/${placeOneId}/groups`,
    {
      title: "Late Night Snacks",
      store: "Blinkit",
      target_amount: 1000,
      delivery_fee: 40,
    },
    userA.token
  );
  const groupId = groupRes.data?.id;
  check("User A creates Blinkit group", groupRes.status === 201 && Boolean(groupId));

  // 11. User B's feed shows it; User C's feed does NOT show it
  const userBFeed = await request("GET", "/feed", null, userB.token);
  const userCFeed = await request("GET", "/feed", null, userC.token);
  const bItem = userBFeed.data?.find((g) => g.id === groupId);
  const cItem = userCFeed.data?.find((g) => g.id === groupId);
  check(
    "User B's feed shows group; User C's feed does NOT",
    userBFeed.status === 200 &&
      bItem?.leader_name === "User A" &&
      bItem?.store === "Blinkit" &&
      bItem?.total === 0 &&
      bItem?.remaining === 1000 &&
      bItem?.member_count === 0 &&
      !cItem
  );

  // 12. ?store=Zomato returns nothing, ?store=Blinkit returns it
  const zomatoFeed = await request("GET", "/feed?store=Zomato", null, userB.token);
  const blinkitFeed = await request("GET", "/feed?store=Blinkit", null, userB.token);
  check(
    "?store=Zomato returns 0 and ?store=Blinkit returns the group",
    zomatoFeed.status === 200 &&
      zomatoFeed.data?.length === 0 &&
      blinkitFeed.status === 200 &&
      blinkitFeed.data?.some((g) => g.id === groupId)
  );

  // 13. User B adds an item -> changing place is blocked (400)
  await request(
    "POST",
    `/groups/${groupId}/items`,
    { name: "Chips", price: 100, quantity: 1 },
    userB.token
  );
  const blockedChangeRes = await request(
    "POST",
    "/me/place",
    { create: { name: `Place Three ${unique}` } },
    userB.token
  );
  check(
    "User B cannot change place while having active item (400)",
    blockedChangeRes.status === 400
  );

  // 14. After User A locks, marks User B paid, and marks delivered, User B can change place
  await request("POST", `/groups/${groupId}/lock`, null, userA.token);
  await request(
    "POST",
    `/groups/${groupId}/payments/${userB.user.id}/mark-paid`,
    { paid: true },
    userA.token
  );
  await request("POST", `/groups/${groupId}/status`, { status: "ordered" }, userA.token);
  await request("POST", `/groups/${groupId}/status`, { status: "delivered" }, userA.token);

  const allowedChangeRes = await request(
    "POST",
    "/me/place",
    { create: { name: `Place Three ${unique}` } },
    userB.token
  );
  check(
    "After lock + paid + delivered, User B can change place",
    allowedChangeRes.status === 201
  );
}

runTests().catch((error) => {
  console.error("Places test failed:", error.message);
  process.exitCode = 1;
});
