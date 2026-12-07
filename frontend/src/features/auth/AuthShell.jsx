export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="auth-shell">
      <section className="auth-hero">
        <div className="brand" style={{ padding: 0 }}>
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <span>
            SYNCD<span className="brand-accent">-UP</span>
          </span>
        </div>

        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>

        <div style={{ fontSize: 12, color: '#788b8f' }}>
          University Teamworking Management System
        </div>
      </section>

      <section className="auth-form-pane">{children}</section>
    </div>
  )
}
