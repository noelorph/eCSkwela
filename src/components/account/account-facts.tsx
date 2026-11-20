export function AccountFacts({ email, role }: { email: string; role: string }) {
  return (
    <section aria-labelledby="account-facts-heading">
      <h2 id="account-facts-heading">Account details</h2>
      <dl>
        <dt>Email</dt><dd>{email}</dd>
        <dt>Role</dt><dd>{role}</dd>
        <dt>Approval status</dt><dd>Approved</dd>
        <dt>Account status</dt><dd>Active</dd>
      </dl>
    </section>
  );
}
