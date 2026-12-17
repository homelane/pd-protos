// The first screen: the tool's name, one question, two logos.
export function BrandGate({ onPick }) {
  return (
    <div className="gate">
      <div className="gate__inner">
        <div className="wordmark wordmark--lg">
          <span className="wordmark__mark" aria-hidden="true">
            ▣
          </span>
          Roster
        </div>
        <h1 className="gate__h1">Which brand are you working in?</h1>
        <div className="gate__cards">
          <button type="button" className="gate__card gate__card--hl" onClick={() => onPick('homelane')} aria-label="HomeLane">
            <img src={BRAND_LOGOS.homelane.src} alt="HomeLane" />
          </button>
          <button
            type="button"
            className="gate__card gate__card--dc"
            disabled
            title="The DesignCafe book joins later"
            aria-label="DesignCafe, later"
            style={{ opacity: 0.45, cursor: 'not-allowed' }}>
            <img src={BRAND_LOGOS.designcafe.src} alt="DesignCafe" />
            <span className="small muted" style={{ display: 'block', marginTop: 6 }}>
              later
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
