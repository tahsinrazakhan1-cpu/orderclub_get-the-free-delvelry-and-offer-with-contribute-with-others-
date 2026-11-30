import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "../styles/landing.css";

function parseAmount(raw) {
  if (String(raw).trim() === "") return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function fmtRupees(n) {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}

// Public landing page for OrderClub; redirects logged-in users straight to /home
export default function LandingPage() {
  const { isLoggedIn } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const [person1, setPerson1] = useState("150");
  const [person2, setPerson2] = useState("200");
  const [person3, setPerson3] = useState("250");
  const [minimum, setMinimum] = useState("500");
  const [fee, setFee] = useState("40");

  if (isLoggedIn) {
    return <Navigate to="/home" replace />;
  }

  const p1 = parseAmount(person1);
  const p2 = parseAmount(person2);
  const p3 = parseAmount(person3);
  const minVal = parseAmount(minimum);
  const feeVal = parseAmount(fee);
  const total = p1 + p2 + p3;
  const unlocked = total >= minVal;

  return (
    <div className="landing-page">
      <header className="topbar">
        <div className="wrap nav">
          <a className="brand" href="#" aria-label="OrderClub home">
            <img
              className="brand-logo"
              src="/orderclub-connected-gradient-logo.png"
              alt="OrderClub logo"
            />
          </a>
          <nav className="navlinks" aria-label="Main navigation">
            <a href="#how-it-works">How it works</a>
            <a href="#features">Features</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="nav-actions">
            <Link className="login" to="/login">
              Log in
            </Link>
            <Link className="btn dark small" to="/signup">
              Get started ↗
            </Link>
            <button
              className="menu-btn"
              type="button"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              {menuOpen ? "×" : "☰"}
            </button>
          </div>
        </div>

        <nav
          className="mobile-menu wrap"
          id="mobile-menu"
          aria-label="Mobile navigation"
          data-open={String(menuOpen)}
        >
          <a href="#how-it-works" onClick={() => setMenuOpen(false)}>
            How it works
          </a>
          <a href="#features" onClick={() => setMenuOpen(false)}>
            Features
          </a>
          <a href="#faq" onClick={() => setMenuOpen(false)}>
            FAQ
          </a>
          <Link to="/login" onClick={() => setMenuOpen(false)}>
            Log in
          </Link>
          <Link className="btn dark" to="/signup" onClick={() => setMenuOpen(false)}>
            Get started ↗
          </Link>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <span className="eyebrow">The neighbourhood group order</span>
              <h1>
                Order together.
                <br />
                <em>Skip the delivery fee.</em>
              </h1>
              <p>
                Bring your hostel, PG or apartment together. Add your items to one shared
                order and get closer to the store’s free-delivery minimum.
              </p>
              <div className="hero-actions">
                <Link className="btn dark" to="/signup">
                  Get started free ↗
                </Link>
                <a className="btn light" href="#how-it-works">
                  See how it works ↓
                </a>
              </div>
              <div className="hero-note">
                Your group leader places the real order on the store’s app.
              </div>
            </div>

            <div className="mock-wrap" aria-label="Example of a group order">
              <span className="mock-label">Example</span>
              <div className="order-card">
                <div className="order-top">
                  <span className="kicker">TONIGHT’S GROUP ORDER</span>
                  <span className="store">Zepto · Groceries</span>
                </div>
                <div className="order-title">Floor 4 favourites</div>
                <div className="order-sub">One cart, a few neighbours</div>
                <div className="people" aria-label="Three neighbours have joined">
                  <span className="person">A</span>
                  <span className="person">R</span>
                  <span className="person">M</span>
                  <small>3 people adding items</small>
                </div>
                <div className="total-row">
                  <strong>₹850 of ₹1,000</strong>
                  <span>minimum for free delivery</span>
                </div>
                <div
                  className="progress"
                  role="progressbar"
                  aria-label="Order progress"
                  aria-valuemin={0}
                  aria-valuemax={1000}
                  aria-valuenow={850}
                >
                  <span />
                </div>
                <p className="unlock">
                  <i aria-hidden="true">↗</i>₹150 to free delivery
                </p>
                <div className="mock-foot">
                  <span>Shared total updates live</span>
                  <strong>↗</strong>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="trust" aria-label="Made for your place">
          <div className="wrap trust-row">
            <strong>Made for hostels, PGs, apartments and societies</strong>
            <div className="tag-row">
              <span className="tag">
                <i className="dot" />
                Hostels
              </span>
              <span className="tag">
                <i className="dot" />
                PGs
              </span>
              <span className="tag">
                <i className="dot" />
                Apartments
              </span>
              <span className="tag">
                <i className="dot" />
                Societies
              </span>
            </div>
          </div>
        </section>

        <section className="section problem">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Small orders add up</span>
              <h2>
                Three separate orders.
                <br />
                Three delivery fees?
              </h2>
              <p>
                When everyone orders alone, nobody reaches the minimum. Put your lists
                together and the same spend can make one complete order.
              </p>
            </div>
            <div className="compare">
              <article className="compare-card">
                <div className="compare-title">
                  <strong>Ordering alone</strong>
                  <span>Before</span>
                </div>
                <div className="money-list">
                  <div className="money-line">
                    <span>Neighbour 1</span>
                    <strong>₹150 + delivery</strong>
                  </div>
                  <div className="money-line">
                    <span>Neighbour 2</span>
                    <strong>₹200 + delivery</strong>
                  </div>
                  <div className="money-line">
                    <span>Neighbour 3</span>
                    <strong>₹250 + delivery</strong>
                  </div>
                </div>
                <div className="compare-total">
                  <span>Three orders</span>
                  <strong>₹600 + 3 fees</strong>
                </div>
                <p className="compare-note">
                  Each order misses the ₹500 minimum, so delivery fees add up.
                </p>
              </article>

              <article className="compare-card good">
                <div className="compare-title">
                  <strong>Ordering together</strong>
                  <span>After</span>
                </div>
                <div className="money-list">
                  <div className="money-line">
                    <span>One shared order</span>
                    <strong>₹600 total</strong>
                  </div>
                  <div className="money-line">
                    <span>Store minimum</span>
                    <strong>₹500</strong>
                  </div>
                  <div className="money-line">
                    <span>Everyone’s items</span>
                    <strong>In one cart</strong>
                  </div>
                </div>
                <div className="compare-total">
                  <span>Free delivery reached</span>
                  <strong>✓ Unlocked</strong>
                </div>
                <p className="compare-note">
                  Together, your ₹600 total crosses the minimum and can unlock free delivery.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="section estimator">
          <div className="wrap estimator-grid">
            <div className="section-head">
              <span className="eyebrow">Try your own numbers</span>
              <h2>Could your place get there?</h2>
              <p>
                Enter three neighbours’ rough totals and see what one shared order might
                look like.
              </p>
            </div>

            <div className="estimate-panel">
              <div className="input-grid">
                <div className="field">
                  <label htmlFor="person1">Neighbour 1 wants</label>
                  <div className="input-wrap">
                    <span>₹</span>
                    <input
                      id="person1"
                      inputMode="decimal"
                      type="number"
                      min="0"
                      step="1"
                      value={person1}
                      onChange={(e) => setPerson1(e.target.value)}
                      placeholder="0"
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="person2">Neighbour 2 wants</label>
                  <div className="input-wrap">
                    <span>₹</span>
                    <input
                      id="person2"
                      inputMode="decimal"
                      type="number"
                      min="0"
                      step="1"
                      value={person2}
                      onChange={(e) => setPerson2(e.target.value)}
                      placeholder="0"
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="person3">Neighbour 3 wants</label>
                  <div className="input-wrap">
                    <span>₹</span>
                    <input
                      id="person3"
                      inputMode="decimal"
                      type="number"
                      min="0"
                      step="1"
                      value={person3}
                      onChange={(e) => setPerson3(e.target.value)}
                      placeholder="0"
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="minimum">Free-delivery minimum</label>
                  <div className="input-wrap">
                    <span>₹</span>
                    <input
                      id="minimum"
                      inputMode="decimal"
                      type="number"
                      min="0"
                      step="1"
                      value={minimum}
                      onChange={(e) => setMinimum(e.target.value)}
                      placeholder="500"
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="fee">Delivery fee per order</label>
                  <div className="input-wrap">
                    <span>₹</span>
                    <input
                      id="fee"
                      inputMode="decimal"
                      type="number"
                      min="0"
                      step="1"
                      value={fee}
                      onChange={(e) => setFee(e.target.value)}
                      placeholder="40"
                    />
                  </div>
                </div>
              </div>

              <div className="estimate-divider" />

              <div className="estimate-result" aria-live="polite">
                <div className="result-head">
                  <div>
                    <div className="result-label">Combined total</div>
                    <div className="result-total">{fmtRupees(total)}</div>
                  </div>
                  <div className="result-label">Illustrative estimate</div>
                </div>
                <p className="result-message">
                  {unlocked
                    ? "Free delivery unlocked!"
                    : `${fmtRupees(Math.max(0, minVal - total))} more to go`}
                </p>
                <div className="saving">
                  <span>Delivery fees saved vs 3 separate orders</span>
                  <strong>{fmtRupees(feeVal * (unlocked ? 3 : 2))}</strong>
                </div>
              </div>
              <p className="estimate-disclaimer">
                Assumes one combined order; store rules and fees can vary.
              </p>
            </div>
          </div>
        </section>

        <section className="section steps" id="how-it-works">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Four simple steps</span>
              <h2>Good things come in group orders.</h2>
              <p>
                Everyone adds what they want. The group can see the total grow together.
              </p>
            </div>
            <div className="step-grid">
              <article className="step">
                <span className="step-no">01</span>
                <span className="step-icon" aria-hidden="true">
                  ⌂
                </span>
                <h3>Join your place</h3>
                <p>Use your hostel, PG or society’s join code.</p>
              </article>
              <article className="step">
                <span className="step-no">02</span>
                <span className="step-icon" aria-hidden="true">
                  ＋
                </span>
                <h3>Start or join</h3>
                <p>Open a group order for the store you’re ordering from.</p>
              </article>
              <article className="step">
                <span className="step-no">03</span>
                <span className="step-icon" aria-hidden="true">
                  ▤
                </span>
                <h3>Add your items</h3>
                <p>Build your part of the shared cart and watch the total grow.</p>
              </article>
              <article className="step">
                <span className="step-no">04</span>
                <span className="step-icon" aria-hidden="true">
                  ↗
                </span>
                <h3>Leader places it</h3>
                <p>The leader orders on the store’s app. Everyone pays their share directly.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="section features" id="features">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Made for ordering together</span>
              <h2>One place to get the group moving.</h2>
              <p>
                Keep the plan, cart and payment check-in together while your group order
                comes together.
              </p>
            </div>
            <div className="feature-grid">
              <article className="feature">
                <span className="feature-icon">⌂</span>
                <h3>Places</h3>
                <p>Join your hostel, PG or society with a code.</p>
              </article>
              <article className="feature">
                <span className="feature-icon">＋</span>
                <h3>Group orders</h3>
                <p>Start an order or join one already going.</p>
              </article>
              <article className="feature">
                <span className="feature-icon">▤</span>
                <h3>Shared cart</h3>
                <p>See everyone’s items and the live combined total.</p>
              </article>
              <article className="feature">
                <span className="feature-icon">☏</span>
                <h3>Group chat</h3>
                <p>Coordinate with people in your group.</p>
              </article>
              <article className="feature">
                <span className="feature-icon">₹</span>
                <h3>Payment tracking</h3>
                <p>The leader can track who has paid.</p>
              </article>
              <article className="feature">
                <span className="feature-icon">⚑</span>
                <h3>Leader controls</h3>
                <p>The group leader manages the order and places it.</p>
              </article>
              <article className="feature">
                <span className="feature-icon">↻</span>
                <h3>Live updates</h3>
                <p>Follow the shared total as items are added.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="section safety">
          <div className="wrap safety-grid">
            <div>
              <div className="section-head">
                <span className="eyebrow">Clear from the start</span>
                <h2>Everyone knows their part.</h2>
                <p>
                  A group order works best when the plan and payment are easy to follow.
                </p>
              </div>
              <div className="safety-list">
                <div className="safety-item">
                  <span className="check">✓</span>
                  <p>People join your place with a code.</p>
                </div>
                <div className="safety-item">
                  <span className="check">✓</span>
                  <p>
                    Each person covers their own items and an equal share of the delivery
                    fee.
                  </p>
                </div>
                <div className="safety-item">
                  <span className="check">✓</span>
                  <p>
                    The group order locks before the leader places it, so items can’t be
                    changed after that.
                  </p>
                </div>
                <div className="safety-item">
                  <span className="check">✓</span>
                  <p>
                    The leader can see who has paid. Money is settled directly with them,
                    for example by UPI.
                  </p>
                </div>
              </div>
            </div>

            <aside className="safety-note">
              <div className="quote-mark">“</div>
              <h3>OrderClub brings the group together.</h3>
              <p>
                The leader places the actual order on the store’s app. OrderClub does not
                place orders or handle payments for stores.
              </p>
            </aside>
          </div>
        </section>

        <section className="section faq" id="faq">
          <div className="wrap faq-layout">
            <div className="section-head">
              <span className="eyebrow">A few things to know</span>
              <h2>Questions, answered.</h2>
              <p>Here are the basics before you get your group together.</p>
            </div>
            <div className="faq-list">
              <details>
                <summary>Is OrderClub free?</summary>
                <p>
                  OrderClub is free to use. You still pay for your own items and any store
                  charges on the order.
                </p>
              </details>
              <details>
                <summary>Do I pay inside the app?</summary>
                <p>No. You pay your group leader directly, for example by UPI.</p>
              </details>
              <details>
                <summary>Does OrderClub place the order for us?</summary>
                <p>No. The group leader places the real order in the store’s app.</p>
              </details>
              <details>
                <summary>What if someone doesn’t pay?</summary>
                <p>
                  The group can see who has paid, and the order locks before the leader
                  places it. Payment is settled directly with the leader.
                </p>
              </details>
              <details>
                <summary>Can I use it for more than one store?</summary>
                <p>
                  Yes. Groups can organize orders for Blinkit, Zomato, Swiggy Instamart,
                  Zepto, Amazon and other stores. OrderClub is independent of them.
                </p>
              </details>
              <details>
                <summary>Who can see my orders?</summary>
                <p>
                  Your order is visible to people in your place who are part of that group
                  order.
                </p>
              </details>
              <details>
                <summary>Do I need to live in the same building?</summary>
                <p>
                  You need to join the same OrderClub place. That can be a hostel, PG,
                  apartment or society.
                </p>
              </details>
            </div>
          </div>
        </section>

        <section className="cta">
          <div className="wrap cta-inner">
            <div>
              <h2>Start your first group order.</h2>
              <p>Invite your neighbours. Put your lists together.</p>
            </div>
            <Link className="btn dark" to="/signup">
              Get started free ↗
            </Link>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap">
          <div className="footer-grid">
            <div className="footer-brand">
              <a className="brand footer-brand-logo" href="#" aria-label="OrderClub home">
                <img
                  className="brand-logo"
                  src="/orderclub-connected-gradient-logo.png"
                  alt="OrderClub logo"
                />
              </a>
              <p>
                One shared order for the people around you. Reach minimums together and
                split the delivery fee.
              </p>
            </div>
            <div>
              <h3>Explore</h3>
              <div className="footer-links">
                <Link to="/login">Log in</Link>
                <Link to="/signup">Sign up</Link>
                <a href="#how-it-works">How it works</a>
                <a href="#faq">FAQ</a>
              </div>
            </div>
            <div>
              <h3>OrderClub</h3>
              <div className="footer-links">
                <span>Built for hostels, PGs &amp; apartments</span>
              </div>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© OrderClub</span>
            <span className="disclaimer">
              OrderClub is an independent project and is not affiliated with Blinkit,
              Zomato, Swiggy, Zepto or Amazon. Store names are used only to describe where
              groups place their orders.
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
