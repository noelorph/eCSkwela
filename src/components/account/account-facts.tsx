export function AccountFacts({ email, role }: { email: string; role: string }) {
  return (
    <section aria-label="Account details">
      <dl>
        <div>
          <dt>Email address</dt>
          <dd>{email}</dd>
        </div>
        <div>
          <dt>Role</dt>
          <dd>{role}</dd>
        </div>
        <div>
          <dt>Approval status</dt>
          <dd>Approved</dd>
        </div>
        <div>
          <dt>Account status</dt>
          <dd>Active</dd>
        </div>
      </dl>
    </section>
  );
}
