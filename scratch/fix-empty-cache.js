const fs = require("fs");
const path = "components/diary-section.tsx";
let s = fs.readFileSync(path, "utf8");

const target = "      try { localStorage.setItem(cacheKey, JSON.stringify(countries)); } catch {}\r\n      return countries;";
const replacement = [
  "      // Chỉ cache khi có dữ liệu thật — tránh cache [] vĩnh viễn khi response rỗng/lỗi tạm thời,",
  "      // vì cache [] sẽ khiến entry biến mất khỏi bộ lọc Country mãi mãi.",
  "      if (countries.length > 0) {",
  "        try { localStorage.setItem(cacheKey, JSON.stringify(countries)); } catch {}",
  "      }",
  "      return countries;",
].join("\r\n");

if (!s.includes(target)) {
  console.error("Target not found");
  process.exit(1);
}
s = s.replace(target, replacement);
fs.writeFileSync(path, s, "utf8");
console.log("OK");
