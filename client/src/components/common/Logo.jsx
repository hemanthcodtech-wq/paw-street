import React from 'react';
import { Link } from 'react-router-dom';

export default function Logo({ size = 'md', showText = true, className = '', to = '/' }) {
  const imgSizeClasses = {
    sm: 'h-7 w-7',
    md: 'h-9 w-9',
    lg: 'h-10 w-10',
    xl: 'h-12 w-12'
  };

  const textSizeClasses = {
    sm: 'text-base',
    md: 'text-lg sm:text-xl',
    lg: 'text-xl sm:text-2xl',
    xl: 'text-2xl sm:text-3xl'
  };

  const content = (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      <img
        src="/paw-emblem.png"
        alt="PAWS NEAR"
        className={`object-contain shrink-0 transition-transform duration-200 group-hover:scale-105 ${imgSizeClasses[size]}`}
      />
      {showText && (
        <span className={`font-heading font-black tracking-tight text-slate-900 leading-none ${textSizeClasses[size]}`}>
          PAWS <span className="text-[#E5A015]">NEAR</span>
        </span>
      )}
    </div>
  );

  if (to) {
    return (
      <Link to={to} className="group focus:outline-none inline-flex items-center">
        {content}
      </Link>
    );
  }

  return content;
}
