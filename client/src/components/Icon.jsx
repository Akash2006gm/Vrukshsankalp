export default function Icon({ name, filled = false, size = 20, className = '', style = {} }) {
  return (
    <span
      className={`material-symbols-rounded${filled ? ' filled' : ''}${className ? ` ${className}` : ''}`}
      style={{ fontSize: size, ...style }}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}
