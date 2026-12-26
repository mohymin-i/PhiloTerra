# Exports the ROCEEH Out of Africa Database (ROAD) through its authors' own
# roadDB package, as CSV files in the folder given. Run by
# scripts/build-prehistory-data.ts.
suppressMessages(library(roadDB))
out <- commandArgs(TRUE)[1]
write.csv(road_get_assemblages(), file.path(out, "assemblages.csv"), row.names = FALSE, na = "")
write.csv(road_get_human_remains(), file.path(out, "human_remains.csv"), row.names = FALSE, na = "")
