#define _POSIX_C_SOURCE 200809L

#include <check.h>
#include <string.h>

#include "../src/status.h"
#include "../src/util.h"

START_TEST(test_status_strings) {
    ck_assert_str_eq(np_status_str(NP_STATUS_OK), "ok");
    ck_assert_str_eq(np_status_str(NP_STATUS_TIMEOUT), "timeout");
    ck_assert_str_eq(np_status_str(NP_STATUS_PERMISSION_DENIED), "permission_denied");
}
END_TEST

START_TEST(test_parse_hex_ip) {
    char buf[64];
    ck_assert_int_eq(np_parse_hex_ip("0100007F", 0, buf, sizeof buf), 0);
    ck_assert_str_eq(buf, "127.0.0.1");
}
END_TEST

static Suite *netprobe_suite(void) {
    Suite *s = suite_create("netprobe");
    TCase *tc = tcase_create("core");
    tcase_add_test(tc, test_status_strings);
    tcase_add_test(tc, test_parse_hex_ip);
    suite_add_tcase(s, tc);
    return s;
}

int main(void) {
    Suite *s = netprobe_suite();
    SRunner *sr = srunner_create(s);
    srunner_run_all(sr, CK_NORMAL);
    int failed = srunner_ntests_failed(sr);
    srunner_free(sr);
    return failed == 0 ? 0 : 1;
}
